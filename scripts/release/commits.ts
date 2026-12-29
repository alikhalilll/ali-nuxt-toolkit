/**
 * Conventional-commit parsing + categorisation for changeset drafting.
 *
 * Pure functions — no fs / git / process access. The caller (`git.ts`) owns
 * reading `git log`; this module just turns raw commit records into the
 * grouped shape the changeset body needs.
 */

/** Conventional-commit categories, in the order they render in the draft. */
export type Category = 'breaking' | 'feat' | 'fix' | 'refactor' | 'other';

export const CATEGORY_HEADINGS: Record<Category, string> = {
  breaking: 'Breaking changes',
  feat: 'Features',
  fix: 'Fixes',
  refactor: 'Refactors',
  other: 'Other changes',
};

/** All categories in render order — iterate this, not Object.keys. */
export const CATEGORIES: readonly Category[] = [
  'breaking',
  'feat',
  'fix',
  'refactor',
  'other',
] as const;

export type RawCommit = {
  /** Full SHA. Short form is derived at render time. */
  sha: string;
  /** Commit subject line (first line of the message). */
  subject: string;
  /** Everything after the subject, trimmed. May be empty. */
  body: string;
};

export type ParsedCommit = {
  sha: string;
  shortSha: string;
  /** Conventional-commit type, lowercased (`feat`, `fix`, `chore`, …). `null` if subject didn't parse. */
  type: string | null;
  /** Scope inside `type(scope): …`, if present. Lowercased. */
  scope: string | null;
  /** `true` if the subject uses the `!` marker or the body has a `BREAKING CHANGE:` footer. */
  breaking: boolean;
  /** Subject minus the `type(scope)!:` prefix. First char capitalised for prose. */
  description: string;
  /** Trimmed, size-capped prose from the commit body — up to a few paragraphs, footers excluded. `null` if empty. */
  bodyBlurb: string | null;
  /** Text of the `BREAKING CHANGE:` footer value, if any. */
  breakingNote: string | null;
  /** GitHub PR number parsed from `(#NN)` at the end of the subject, if any. */
  prNumber: number | null;
  /** The category this commit falls into for grouping. Driven by `type` + `breaking`. */
  category: Category;
};

/**
 * Conventional-commit header regex. Keeps it deliberately simple — real-world
 * subjects are messy enough that trying to be clever (nested parens, unicode
 * scopes) causes more false negatives than it prevents.
 *
 * Captures:
 *   1. type (e.g. `feat`)
 *   2. scope (optional, e.g. `a-tel-input` from `feat(a-tel-input)`)
 *   3. breaking marker `!` (optional)
 *   4. description (everything after the colon)
 */
const HEADER_RE = /^([a-z]+)(?:\(([^)]+)\))?(!?):\s*(.+)$/i;

/**
 * GitHub-squash-merge suffix: `foo bar (#123)`. Only matches a trailing group
 * so we don't eat parentheticals inside the subject.
 */
const PR_SUFFIX_RE = /\s*\(#(\d+)\)\s*$/;

/**
 * `BREAKING CHANGE: …` footer. Captures from the footer keyword through the
 * next blank line, next conventional footer, or end-of-body — so multi-line
 * migration notes survive the extraction.
 *
 * `[^]` matches any character including newlines; the lazy quantifier plus
 * the lookahead keep us from eating adjacent footers like `Co-authored-by:`.
 * Notably, the `/m` flag is NOT set — in multiline mode `$` matches
 * end-of-line, which would truncate the capture to the first line. We anchor
 * the key with `(?:^|\n)` instead so it still only matches at line starts.
 */
const BREAKING_FOOTER_RE = /(?:^|\n)BREAKING[- ]CHANGE:\s*([^]+?)(?=\n\s*\n|\n[A-Z][A-Za-z-]+:|$)/i;

/** Conventional-commit footer keys we treat as metadata, not changelog content. */
const FOOTER_KEYS_RE =
  /^(?:BREAKING[- ]CHANGE|Co-authored-by|Signed-off-by|Refs?|Closes|Fixes|Resolves|See-also|Reviewed-by|Acked-by|Reported-by|Tested-by|Cc):/i;

/**
 * Map a conventional-commit `type` to our rendered category.
 * Unrecognised types fall through to `other` — that's deliberate, so a new
 * `style:` or `ci:` commit doesn't disappear silently.
 */
function categoryFor(type: string | null, breaking: boolean): Category {
  if (breaking) return 'breaking';
  if (!type) return 'other';
  switch (type.toLowerCase()) {
    case 'feat':
      return 'feat';
    case 'fix':
    case 'perf':
      return 'fix';
    case 'refactor':
    case 'revert':
      return 'refactor';
    default:
      return 'other';
  }
}

/** How many body paragraphs we keep in the per-commit blurb. Squash-merge bodies can run long. */
const BODY_PARAGRAPH_BUDGET = 3;
/** Hard character cap on the blurb — a safety net for pathologically long bodies. */
const BODY_CHAR_BUDGET = 1200;

/**
 * Pull a "blurb" out of a commit body — up to `BODY_PARAGRAPH_BUDGET`
 * paragraphs separated by blank lines, excluding conventional-commit
 * footers (`BREAKING CHANGE:`, `Co-authored-by:`, …). Preserves list-item
 * lines (`* ...`, `- ...`) because squash-merge PR bodies in this repo are
 * literally lists of per-commit subjects + descriptions, and dropping them
 * would strip all the signal.
 *
 * Why not the whole body: commit bodies here are long and detailed — great
 * for history, noisy in a changelog bullet. The first few paragraphs are
 * the "what / why" summary; implementation notes can be read on GitHub
 * via the linked SHA.
 */
function bodyBlurb(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return null;

  const paragraphs: string[] = [];
  let currentLines: string[] = [];
  const flush = () => {
    if (currentLines.length === 0) return;
    paragraphs.push(currentLines.join('\n').trim());
    currentLines = [];
  };

  for (const rawLine of trimmed.split('\n')) {
    const line = rawLine.replace(/\s+$/, ''); // right-trim; keep leading indent
    if (!line.trim()) {
      flush();
      if (paragraphs.length >= BODY_PARAGRAPH_BUDGET) break;
      continue;
    }
    if (FOOTER_KEYS_RE.test(line.trim())) {
      flush();
      break;
    }
    currentLines.push(line);
  }
  flush();

  if (paragraphs.length === 0) return null;
  const kept = paragraphs.slice(0, BODY_PARAGRAPH_BUDGET).join('\n\n');
  if (kept.length <= BODY_CHAR_BUDGET) return kept;
  // Truncate on a word boundary so the ellipsis doesn't hang off a partial word.
  const cut = kept.slice(0, BODY_CHAR_BUDGET).replace(/\s+\S*$/, '');
  return `${cut}…`;
}

function extractBreakingNote(body: string): string | null {
  const match = body.match(BREAKING_FOOTER_RE);
  if (!match) return null;
  // Normalise internal whitespace: commit bodies hard-wrap at 72 chars, but a
  // changelog renderer will re-wrap for us, so collapse newlines to spaces.
  return match[1].replace(/\s+/g, ' ').trim();
}

function capitaliseFirst(s: string): string {
  if (!s) return s;
  return s[0].toUpperCase() + s.slice(1);
}

/**
 * Parse one raw commit record into the grouped/rendered shape. Never throws —
 * an unparseable subject just yields `{ type: null, category: 'other' }` so
 * the changeset still mentions the commit.
 */
export function parseCommit(raw: RawCommit): ParsedCommit {
  const sha = raw.sha;
  const shortSha = sha.slice(0, 7);

  // PR suffix first — we strip it from the subject so `(#NN)` doesn't leak
  // into the rendered description; the PR link is surfaced separately.
  const prMatch = raw.subject.match(PR_SUFFIX_RE);
  const prNumber = prMatch ? Number(prMatch[1]) : null;
  const subjectNoPr = prNumber ? raw.subject.replace(PR_SUFFIX_RE, '').trim() : raw.subject.trim();

  const headerMatch = subjectNoPr.match(HEADER_RE);
  let type: string | null = null;
  let scope: string | null = null;
  let bangBreaking = false;
  let description = subjectNoPr;

  if (headerMatch) {
    type = headerMatch[1].toLowerCase();
    scope = headerMatch[2] ? headerMatch[2].toLowerCase() : null;
    bangBreaking = headerMatch[3] === '!';
    description = headerMatch[4].trim();
  }

  const breakingNote = extractBreakingNote(raw.body);
  const breaking = bangBreaking || breakingNote !== null;

  return {
    sha,
    shortSha,
    type,
    scope,
    breaking,
    description: capitaliseFirst(description),
    bodyBlurb: bodyBlurb(raw.body),
    breakingNote,
    prNumber,
    category: categoryFor(type, breaking),
  };
}

/** Parse a batch, drop commits that are obvious release-plumbing noise. */
export function parseAndFilterCommits(raw: RawCommit[]): ParsedCommit[] {
  const out: ParsedCommit[] = [];
  for (const r of raw) {
    const parsed = parseCommit(r);
    if (isReleaseNoise(parsed)) continue;
    out.push(parsed);
  }
  return out;
}

/**
 * Filter out commits the release pipeline produces itself — their presence in
 * a changelog is redundant with the release machinery that wrote them. We
 * still render `chore(release): version packages` if a human somehow committed
 * one by hand (shouldn't happen, but we don't want to swallow signal).
 */
function isReleaseNoise(c: ParsedCommit): boolean {
  if (c.type !== 'chore') return false;
  if (!c.scope) return false;
  // Scopes the release-prep + changesets action produce.
  return c.scope === 'changesets' || c.scope === 'release';
}

/** Group parsed commits by their `category` field. Order inside each group preserved. */
export function groupByCategory(commits: ParsedCommit[]): Record<Category, ParsedCommit[]> {
  const out: Record<Category, ParsedCommit[]> = {
    breaking: [],
    feat: [],
    fix: [],
    refactor: [],
    other: [],
  };
  for (const c of commits) out[c.category].push(c);
  return out;
}
