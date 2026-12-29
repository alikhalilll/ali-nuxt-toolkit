import path from 'node:path';
import { capture, run } from '../lib/exec.ts';
import { die } from '../lib/logger.ts';
import { ROOT } from '../lib/constants.ts';
import type { RawCommit } from './commits.ts';

export function currentBranch(): string {
  return capture('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
}

export function ensureGitClean(): void {
  const status = capture('git', ['status', '--porcelain']);
  if (status) {
    die(
      `Git working tree is not clean. Commit or stash first:\n${status
        .split('\n')
        .map((l) => '    ' + l)
        .join('\n')}`
    );
  }
}

export function ensureOnBranch(expected: string): void {
  const actual = currentBranch();
  if (actual !== expected) {
    die(`Expected to be on branch "${expected}" but you are on "${actual}".`);
  }
}

export function commitAll(message: string, { dryRun = false }: { dryRun?: boolean } = {}): void {
  if (dryRun) return;
  run('git', ['add', '.']);
  run('git', ['commit', '-m', message]);
}

export function pushBranch(branch: string, { dryRun = false }: { dryRun?: boolean } = {}): void {
  if (dryRun) return;
  run('git', ['push', 'origin', branch]);
}

/**
 * Most recent tag for a package, matching the `<npmName>@<version>` convention
 * this repo uses (see `git tag --list`), restricted to tags reachable from
 * HEAD. Returns `null` if the package has never been released on this line of
 * history — the caller then falls back to "all history".
 *
 * `--merged HEAD` is critical: the Changesets action creates its tags on the
 * release PR's commit, which lives on a side branch until the PR merges. If
 * we didn't filter, a pending `v3.0.0` tag on an unmerged release PR would
 * mask every commit on master since `v2.0.0`, and the changeset body would
 * say "no changes" even though the current branch has real work on it.
 *
 * Sorted by creator-date descending so a back-dated tag (e.g. a manual fixup)
 * can't bury the real latest release.
 */
export function lastReleaseTag(npmName: string): string | null {
  const pattern = `${npmName}@*`;
  const out = capture('git', ['tag', '-l', pattern, '--sort=-creatordate', '--merged', 'HEAD']);
  if (!out) return null;
  const [first] = out.split('\n');
  return first?.trim() || null;
}

/**
 * Commits that touched `pkgDir` since `since` (exclusive), newest first. Uses
 * an ASCII RS (0x1e) separator between records and a US (0x1f) between fields
 * so multi-line bodies survive the round-trip — splitting on `\n` would break
 * on any commit with a body paragraph.
 *
 * `--follow` is intentionally not passed: it's single-file only and the input
 * here is a directory. Rename detection isn't needed anyway because every
 * publishable package has lived at a stable path.
 */
export function commitsSincePath(since: string | null, pkgDir: string): RawCommit[] {
  const FIELD = '\x1f';
  const RECORD = '\x1e';
  const format = ['%H', '%s', '%b'].join(FIELD) + RECORD;
  const range = since ? `${since}..HEAD` : 'HEAD';
  const relDir = path.relative(ROOT, pkgDir);

  const out = capture('git', ['log', range, `--format=${format}`, '--no-merges', '--', relDir]);
  if (!out) return [];

  const records = out
    .split(RECORD)
    .map((r) => r.trim())
    .filter(Boolean);
  const commits: RawCommit[] = [];
  for (const record of records) {
    const [sha = '', subject = '', ...rest] = record.split(FIELD);
    // Body may itself contain FIELD chars if a commit message literally held
    // 0x1f (vanishingly unlikely — flag it with a rejoin anyway).
    const body = rest.join(FIELD).trim();
    if (!sha) continue;
    commits.push({ sha, subject, body });
  }
  return commits;
}
