/**
 * Minimal `$EDITOR` wrapper for the changeset-body refinement step.
 *
 * Scope is intentionally narrow: write draft to a temp file, hand it to the
 * user's editor, read it back. Everything else (templating, filtering,
 * committing) lives one layer up.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

/**
 * Instructions are wrapped in an HTML comment block (`<!-- … -->`) and
 * stripped on read-back. Why HTML comments instead of a line-prefix like
 * `> `: a `> ` prefix collides with markdown blockquotes, and lint-staged's
 * prettier pass in this repo rewrites `>\n\nX` into `> X` — turning a stray
 * separator line into a blockquote-prefixed title on the first line of the
 * body. HTML comments can't collide: markdown renderers (including the
 * Changesets action's CHANGELOG generator) already hide them, so a leaked
 * one is cosmetically harmless.
 */
const INSTRUCTION_BLOCK_RE = /<!--[^]*?-->\s*/g;

export type OpenEditorResult =
  | { kind: 'edited'; content: string }
  | { kind: 'unchanged'; content: string }
  | { kind: 'empty' };

/**
 * Opens the given draft in `$EDITOR` (fallback `vi`). Returns:
 *   - `{ kind: 'edited', content }` when the user saved real changes
 *   - `{ kind: 'unchanged', content }` when the saved file matches the draft byte-for-byte
 *   - `{ kind: 'empty' }` when the user emptied the file entirely (treat as abort)
 *
 * Instruction lines (prefixed `> `) are stripped from the returned content on
 * every path — they're scaffolding for the user, not changelog copy.
 *
 * `stdio: 'inherit'` lets the editor own the TTY. The release script spinner
 * is paused by the caller around this call.
 */
export function openInEditor(initial: string, label = 'changeset'): OpenEditorResult {
  const file = path.join(os.tmpdir(), `${label}-${randomUUID()}.md`);
  fs.writeFileSync(file, initial);

  try {
    const editor = resolveEditor();
    const { command, args } = splitEditorCommand(editor);
    const result = spawnSync(command, [...args, file], { stdio: 'inherit' });
    if (result.status !== 0) {
      // Editor exit code non-zero — most commonly ^C'ing out of vim. Fall back
      // to the draft; the caller decides whether to commit or abort.
      return { kind: 'unchanged', content: stripInstructions(initial) };
    }

    const after = fs.readFileSync(file, 'utf8');
    const cleaned = stripInstructions(after).trim();
    if (!cleaned) return { kind: 'empty' };

    const initialCleaned = stripInstructions(initial).trim();
    if (cleaned === initialCleaned) {
      return { kind: 'unchanged', content: cleaned };
    }
    return { kind: 'edited', content: cleaned };
  } finally {
    // Best-effort cleanup — tmp files age out anyway, but no reason to leak.
    try {
      fs.unlinkSync(file);
    } catch {
      /* already gone */
    }
  }
}

/**
 * Strip every `<!-- … -->` block (our instruction convention). The trailing
 * whitespace swallow keeps us from leaving a dangling blank line where the
 * comment used to be.
 */
function stripInstructions(content: string): string {
  return content.replace(INSTRUCTION_BLOCK_RE, '');
}

function resolveEditor(): string {
  return process.env.VISUAL || process.env.EDITOR || 'vi';
}

/**
 * Users often set `EDITOR='code --wait'` — split so `spawnSync` doesn't treat
 * the whole string as the binary name. Quoted args aren't supported; nobody
 * sets `EDITOR` to something exotic enough to need them.
 */
function splitEditorCommand(spec: string): { command: string; args: string[] } {
  const parts = spec.split(/\s+/).filter(Boolean);
  const [command = 'vi', ...args] = parts;
  return { command, args };
}
