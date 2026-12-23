#!/usr/bin/env tsx
/**
 * inline-css-imports.ts (shared)
 *
 * Inlines `@import` directives in `dist/styles.css` at build time so the shipped
 * file is self-contained — consumers do not need the upstream chain packages
 * installed, and their bundler does not need to resolve bare specifiers in CSS.
 *
 * Why this exists:
 *   `a-tel-input/styles.src.css` says `@import '@alikhalilll/a-responsive-popover/styles.css'`;
 *   `a-responsive-popover/styles.src.css` chains to `a-popover` and `a-drawer`.
 *   Those packages are listed only under this package's `devDependencies` (they
 *   are build-time workspace dependencies, not runtime ones — the component's
 *   compiled JS doesn't import from them). Leaving the `@import` directive in
 *   the shipped CSS would require consumers to also install the full chain,
 *   or their bundler would fail to resolve `@alikhalilll/a-responsive-popover`.
 *   Inlining at build time mirrors what Tailwind's old @import-resolver did —
 *   just without Tailwind.
 *
 * Resolution model:
 *   `@import '@scope/pkg/path/to/file.css'` → walk up from CWD looking for a
 *   `node_modules/@scope/pkg/` folder (handles pnpm's hoisted-vs-nested layout),
 *   then read `path/to/file.css` relative to it. Recurses so multi-level chains
 *   resolve. Dedupes by absolute path so the same file isn't inlined twice if
 *   the chain reaches it from multiple paths.
 *
 * Run from a package directory, after `seed-dist-styles` (which copied
 * `styles.src.css` → `dist/styles.css`) and BEFORE `merge-sfc-styles` (so the
 * SFC bundle still appends after the inlined upstream content).
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const DIST = 'dist/styles.css';

/**
 * Read a file, treating ENOENT as a hard build error with a friendly message.
 * Deliberately avoids the `fs.existsSync(p) + fs.readFileSync(p)` sequence —
 * the gap between check and use is a TOCTOU race (CodeQL rule
 * `js/file-system-race`) because a concurrent writer can rename, unlink, or
 * replace the file between the two syscalls.
 */
function readRequiredFile(filePath: string, missingMsg: string): string {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      console.error(`inline-css-imports: ${missingMsg}`);
      process.exit(1);
    }
    throw err;
  }
}

/**
 * Resolve a CSS `@import` specifier the way a modern bundler would:
 *   1. For bare specifiers (`@scope/pkg/subpath`), respect the target package's
 *      `exports` map — a specifier like `@scope/pkg/styles.css` must go through
 *      `exports["./styles.css"]`, which typically points to `./dist/styles.css`
 *      and bypasses the file at the package root.
 *   2. Fall back to a naive node_modules walk for the rare specifier that
 *      doesn't correspond to an `exports` entry (relative / absolute paths or
 *      legacy packages without an `exports` field).
 *
 * Uses `createRequire(originFile).resolve(spec)` which honors `exports` because
 * Node's CommonJS resolver walks the full subpath-exports algorithm.
 */
function resolveSpec(spec: string, originFile: string): string | null {
  // Phase 1: exports-aware resolution via Node's own resolver.
  try {
    const req = createRequire(pathToFileURL(originFile));
    return req.resolve(spec);
  } catch {
    // ERR_PACKAGE_PATH_NOT_EXPORTED or similar — fall through.
  }
  // Phase 2: walk-up node_modules fallback for legacy / non-exports packages.
  let dir = path.dirname(originFile);

  while (true) {
    const candidate = path.join(dir, 'node_modules', spec);
    // Try `realpathSync` directly — it throws ENOENT when the file doesn't
    // exist, which is equivalent to `existsSync` returning false but without
    // the check-then-use TOCTOU gap.
    try {
      return fs.realpathSync(candidate);
    } catch {
      // Not present at this level; continue walking up.
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Matches `@import '…';` and `@import "…";` (with optional url() wrapper). */
const importRe = /@import\s+(?:url\(\s*)?["']([^"')]+)["']\s*(?:\))?\s*;/g;

/** Set of absolute paths already inlined (dedupe cross-chain duplicates). */
const inlined = new Set<string>();

function inlineOne(css: string, originFile: string): string {
  const originDir = path.dirname(originFile);
  return css.replace(importRe, (match, spec: string) => {
    let resolved: string | null;
    if (spec.startsWith('.') || spec.startsWith('/')) {
      // Relative or absolute file path — no `existsSync` here; the
      // `readFileSync` below is wrapped in try/catch so a missing file
      // produces the same "could not resolve" warning without the TOCTOU gap.
      resolved = path.resolve(originDir, spec);
    } else {
      // Bare specifier → exports-aware resolution
      resolved = resolveSpec(spec, originFile);
    }
    if (!resolved) {
      console.warn(
        `inline-css-imports: could not resolve "${spec}" from ${originFile} — leaving directive in place`
      );
      return match;
    }
    if (inlined.has(resolved)) {
      // Already included via another chain hop — strip.
      return `/* inline-css-imports: deduped @import '${spec}' */`;
    }
    inlined.add(resolved);
    let content: string;
    try {
      content = fs.readFileSync(resolved, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        // Roll back the dedupe entry so a later hop can retry resolution.
        inlined.delete(resolved);
        console.warn(
          `inline-css-imports: could not resolve "${spec}" from ${originFile} — leaving directive in place`
        );
        return match;
      }
      throw err;
    }
    // Recurse: a chained file may itself contain @import directives.
    const expanded = inlineOne(content, resolved);
    return `/* --- inlined from ${spec} --- */\n${expanded}\n/* --- end inlined from ${spec} --- */`;
  });
}

const original = readRequiredFile(DIST, `${DIST} missing (did seed-dist-styles run?)`);
const expanded = inlineOne(original, path.resolve(DIST));
fs.writeFileSync(DIST, expanded);

const delta = expanded.length - original.length;
console.log(
  `inline-css-imports: ${original.length} → ${expanded.length} bytes (${delta >= 0 ? '+' : ''}${delta}), ${inlined.size} upstream file(s) inlined`
);
