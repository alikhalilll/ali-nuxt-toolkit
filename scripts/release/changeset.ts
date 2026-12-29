/**
 * Auto-emit a Changesets entry for each release run.
 *
 * The release script bumps versions and publishes directly, so we don't call
 * `changeset version` (that would double-bump). Instead we write a frontmatter
 * file under `.changeset/` documenting which packages shipped at which bump
 * type. Later, `pnpm changeset version` consumes it to regenerate CHANGELOG.md
 * for each affected package — keeping a paper trail of every release without
 * making the release flow depend on the Changesets state machine.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, packageDir } from '../lib/constants.ts';
import { commitsSincePath, lastReleaseTag } from './git.ts';
import {
  CATEGORIES,
  CATEGORY_HEADINGS,
  groupByCategory,
  parseAndFilterCommits,
  type ParsedCommit,
} from './commits.ts';

export type ChangesetEntry = {
  /** Published npm name, e.g. `@alikhalilll/a-tel-input`. */
  name: string;
  /** Bump kind — Changesets only recognises major/minor/patch. */
  bump: 'major' | 'minor' | 'patch';
};

/**
 * Write a single `.changeset/<id>.md` documenting this release. Returns the
 * file path so the caller can stage/commit it. No-op if `entries` is empty.
 *
 * Skips `none` bumps automatically — the changeset format has no concept of
 * "no-op" entries.
 */
export function writeChangeset(
  entries: ChangesetEntry[],
  body: string,
  opts: { dryRun?: boolean } = {}
): string | null {
  const real = entries.filter((e) => e.bump !== ('none' as unknown));
  if (real.length === 0) return null;

  const dir = path.join(ROOT, '.changeset');
  if (!fs.existsSync(dir)) return null; // changesets not initialised — silently skip

  const id = `release-${stamp()}-${randSlug()}`;
  const filePath = path.join(dir, `${id}.md`);
  const frontmatter = real.map((e) => `'${e.name}': ${e.bump}`).join('\n');
  // Guarantee a single trailing newline — Changesets' parser is tolerant but
  // some editors (and the `changesets` action's diff view) render cleaner
  // when the file ends on `\n` rather than `\n\n`.
  const trimmedBody = body.trim();
  const fileBody = `---\n${frontmatter}\n---\n\n${trimmedBody}\n`;

  if (opts.dryRun) return filePath;

  fs.writeFileSync(filePath, fileBody);
  return filePath;
}

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function randSlug(): string {
  // Six-char base36 — collision-resistant enough for per-minute releases.
  return Math.floor(Math.random() * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
}

/**
 * One entry in the release plan — enough info to look up commits for that
 * package and render its section. Shape matches what `index.ts` already
 * constructs, so the caller passes its `plan` array in directly.
 */
export type PlanItem = {
  /** On-disk package directory name (e.g. `a-tel-input`), used for `packageDir()`. */
  dir: string;
  /** npm name (`@alikhalilll/a-tel-input`). Also the tag prefix for last-release lookup. */
  name: string;
  previousVersion: string;
  nextVersion: string;
};

export type DraftOptions = {
  /**
   * GitHub `owner/repo` for linking commit SHAs and PR numbers. Omit to
   * render bare `abc1234` and `#42` instead of autolinks.
   */
  githubRepo?: string;
  /**
   * Repo for the default-branch commit base. If no last-release tag exists
   * for a package, we fall back to "root-commit..HEAD" so the first release
   * still gets a changelog.
   */
  fallbackBase?: string;
};

/**
 * Build the full markdown body for a changeset. Structure:
 *
 *   Release pkg-a@1.2.3, pkg-b@0.4.0
 *
 *   ### @alikhalilll/pkg-a (1.2.3)
 *
 *   **Breaking changes**
 *   - **description** (abc1234, #88)
 *     body paragraph...
 *
 *   **Fixes**
 *   - ...
 *
 *   ### @alikhalilll/pkg-b (0.4.0)
 *   ...
 *
 * Commits are pulled from `git log <lastTag>..HEAD -- <pkgDir>` per package.
 * A package with no commits since its last tag gets a `_No changes since …_`
 * placeholder — rare, but keeps the section from being silently absent.
 */
export function buildDraftSummary(plan: PlanItem[], opts: DraftOptions = {}): string {
  const titleLine = `Release ${plan.map((p) => `${p.name}@${p.nextVersion}`).join(', ')}`;
  const sections: string[] = [titleLine];

  for (const item of plan) {
    sections.push(renderPackageSection(item, opts));
  }
  return sections.join('\n\n');
}

function renderPackageSection(item: PlanItem, opts: DraftOptions): string {
  const dir = packageDir(item.dir);
  const since = lastReleaseTag(item.name);
  const raw = commitsSincePath(since, dir);
  const commits = parseAndFilterCommits(raw);

  const heading = `### ${item.name} (${item.previousVersion} → ${item.nextVersion})`;

  if (commits.length === 0) {
    const sinceLabel = since ? `since \`${since}\`` : 'in repo history';
    return `${heading}\n\n_No source changes ${sinceLabel}. Release prepped for coordination with other packages in this batch._`;
  }

  const grouped = groupByCategory(commits);
  const parts: string[] = [heading];

  for (const cat of CATEGORIES) {
    const list = grouped[cat];
    if (list.length === 0) continue;
    parts.push(`**${CATEGORY_HEADINGS[cat]}**`);
    parts.push(list.map((c) => renderBullet(c, opts)).join('\n\n'));
  }

  return parts.join('\n\n');
}

/**
 * Render a single commit as a comprehensive bullet. Shape:
 *
 *   - **Subject line** ([`abc1234`](link), [#42](link))
 *
 *     First-paragraph body prose that explains the change.
 *
 *     > Breaking: footer text if the commit was marked BREAKING CHANGE.
 *
 * The leading `-` keeps it a valid markdown list item; the continuation
 * paragraph is indented 2 spaces so markdown renderers associate it with
 * the bullet instead of breaking the list.
 */
function renderBullet(c: ParsedCommit, opts: DraftOptions): string {
  const scopePrefix = c.scope ? `\`${c.scope}\`: ` : '';
  const headParts: string[] = [`- **${scopePrefix}${c.description}**`];

  const refs: string[] = [];
  refs.push(renderShaRef(c.shortSha, c.sha, opts));
  if (c.prNumber) refs.push(renderPrRef(c.prNumber, opts));
  headParts.push(`(${refs.join(', ')})`);

  const lines: string[] = [headParts.join(' ')];

  if (c.bodyBlurb) {
    lines.push('');
    lines.push(indentContinuation(c.bodyBlurb));
  }

  if (c.breakingNote) {
    lines.push('');
    lines.push(`  > **Breaking:** ${c.breakingNote}`);
  }

  return lines.join('\n');
}

/**
 * Indent every line of a multi-paragraph blurb by two spaces so markdown
 * renderers treat the whole thing as a continuation of the preceding list
 * item. Blank lines stay blank (no trailing whitespace) because trailing
 * spaces on blank lines upset some linters.
 */
function indentContinuation(text: string): string {
  return text
    .split('\n')
    .map((line) => (line.trim() === '' ? '' : `  ${line}`))
    .join('\n');
}

function renderShaRef(shortSha: string, fullSha: string, opts: DraftOptions): string {
  if (!opts.githubRepo) return `\`${shortSha}\``;
  return `[\`${shortSha}\`](https://github.com/${opts.githubRepo}/commit/${fullSha})`;
}

function renderPrRef(num: number, opts: DraftOptions): string {
  if (!opts.githubRepo) return `#${num}`;
  return `[#${num}](https://github.com/${opts.githubRepo}/pull/${num})`;
}

/**
 * HTML-comment instruction block injected at the top of the editor draft.
 * `openInEditor` strips every `<!-- … -->` on read-back so instructions
 * never land in the committed file. We use HTML comments (not a `> `
 * prefix) because:
 *   - A `> ` prefix collides with legitimate markdown blockquotes in the body.
 *   - lint-staged's prettier pass merges `>` + blank line + text into
 *     `> text`, which then becomes a blockquoted title on the first body
 *     line — exactly the bug this format was introduced to fix.
 *   - Markdown renderers (including the Changesets action's CHANGELOG
 *     generator) already hide HTML comments, so a leaked instruction
 *     block is cosmetically harmless rather than title-breaking.
 */
export function editorInstructions(): string {
  return [
    '<!--',
    'Edit the changeset body below. This comment block is stripped on save.',
    '',
    '- Keep the Release line as the first line — the Changesets action uses',
    '  it as the CHANGELOG section title.',
    '- Delete bullets that are noise (dep bumps, internal chores).',
    '- Expand bullets with migration notes when a change needs them.',
    '- Save and exit normally to accept. Save an empty file to abort.',
    '-->',
    '',
  ].join('\n');
}
