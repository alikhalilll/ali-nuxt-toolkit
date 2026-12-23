#!/usr/bin/env tsx
/**
 * verify-no-globals.ts (shared)
 *
 * Fails the build if `dist/styles.css` contains any of the global Tailwind
 * artifacts that collide with consumer design systems (Nuxt UI, consumer
 * Tailwind, Vuetify, etc.):
 *
 *   - `@property --tw-*` typed custom-property registrations
 *   - `*, :before, :after, ::backdrop { ... }` reset rule
 *   - `:root { --spacing: … }` / `:root { --default-transition-* : … }` anchors
 *   - `@layer properties|utilities|components|base` blocks
 *   - Top-level class selectors that are NOT prefixed with `.a-` (our BEM
 *     component-class convention) and are NOT inside a Vue SFC `[data-v-*]`
 *     scoped block.
 *
 * Package-specific intentional globals (attribute selectors like `[ask-loading]`,
 * custom properties with `--ak-*` / `--ask-*` prefixes, keyframes prefixed `a-*`)
 * are allowed — only Tailwind-style leaks are flagged.
 *
 * Run from a package directory after `merge-sfc-styles.ts`.
 */

import { readFileSync } from 'node:fs';
import process from 'node:process';

const distPath = 'dist/styles.css';

/**
 * Read `distPath` directly — avoids the `existsSync(p) + readFileSync(p)`
 * TOCTOU race (CodeQL `js/file-system-race`). `readFileSync` throws ENOENT
 * with the same effective result when the file is missing; we convert that
 * to the previous friendly error message + non-zero exit.
 */
let raw: string;
try {
  raw = readFileSync(distPath, 'utf8');
} catch (err) {
  if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
    console.error(`verify-no-globals: FAILED — ${distPath} does not exist`);
    process.exit(1);
  }
  throw err;
}
// Strip CSS comments before pattern-matching so the stub's own documentation
// (which may mention `@property --tw-*` etc. in prose) doesn't trigger false
// positives. `/* … */` can span multiple lines and may be nested in rare cases;
// we only strip one level, which is enough for anything our builds emit.
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const problems: string[] = [];

// 1. Tailwind @property --tw-* registrations
if (/@property\s+--tw-/i.test(css)) {
  problems.push(
    '`@property --tw-*` declaration(s) — Tailwind typed custom-property registration leaked.'
  );
}

// 2. Tailwind universal reset: `*, :before, :after, ::backdrop`
if (/\*\s*,\s*(?::before|::before|:after|::after|::backdrop)/i.test(css)) {
  problems.push('`*, :before/:after/::backdrop { … }` reset rule — Tailwind preflight leaked.');
}

// 3. :root anchors that only make sense for Tailwind utilities
if (/:root[^{]*\{[^}]*--spacing\s*:/i.test(css)) {
  problems.push('`:root { --spacing: … }` — Tailwind spacing anchor leaked.');
}
if (/:root[^{]*\{[^}]*--default-transition-/i.test(css)) {
  problems.push('`:root { --default-transition-*: … }` — Tailwind transition anchor leaked.');
}

// 4. Tailwind-named cascade layers
if (/@layer\s+(properties|utilities|components|base)\b/i.test(css)) {
  problems.push(
    '`@layer properties|utilities|components|base { … }` — Tailwind cascade layer leaked.'
  );
}

// 5. Top-level class selectors that aren't `.a-*` BEM and aren't scoped by Vue
//    — i.e. leaked generic Tailwind utilities like `.flex`, `.container`, `.ring`.
//    Strategy: strip Vue scoped blocks (which carry `[data-v-...]`) first, then
//    pull every `.foo` selector from what remains.
const withoutScoped = css.replace(/[^{}]*\[data-v-[a-z0-9]+\][^{]*\{[^}]*\}/gi, '');
const classRe = /(?:^|[\s,{>+~])\.([A-Za-z_][\w-]*)/g;
const found = new Set<string>();
let m: RegExpExecArray | null;
while ((m = classRe.exec(withoutScoped)) !== null) found.add(m[1]);

// Allowlist:
//   - Any class prefixed `a-` (our BEM convention: `.a-popover__content`, etc.)
//   - `dark` / `light` (consumer color-mode target classes — NOT ours to own, but
//     also not Tailwind leaks; they belong to tokens.css which the consumer imports
//     separately; our dist should never contain them, but we tolerate them here
//     in case a package deliberately writes a `.dark .foo` rule).
const leaked = [...found].filter(
  (name) => !name.startsWith('a-') && name !== 'dark' && name !== 'light'
);

if (leaked.length > 0) {
  const sample = leaked.slice(0, 10).join(', ');
  problems.push(
    `unscoped non-\`.a-*\` class selectors leaked: ${sample}${leaked.length > 10 ? `, … (${leaked.length} total)` : ''}`
  );
}

if (problems.length > 0) {
  console.error(
    'verify-no-globals: FAILED — dist/styles.css contains CSS that will leak into consumer apps:'
  );
  for (const p of problems) console.error(`  - ${p}`);
  console.error('');
  console.error(
    "Why this matters: shipped CSS that is not scoped collides with the consumer's design system"
  );
  console.error(
    '(Nuxt UI, consumer Tailwind) via source-order override. The component may look fine in isolation'
  );
  console.error(
    'but will silently break .text-foreground, .container, .ring, --spacing-driven utilities, etc.'
  );
  console.error('');
  console.error(
    "Fix: remove any `@import 'tailwindcss'` / `@import 'tailwindcss/utilities.css'` /"
  );
  console.error(
    '`@source` directives from styles.src.css. All component visual styles must live in'
  );
  console.error(
    'Vue SFC `<style scoped>` blocks (which compile to `[data-v-…]` attribute selectors) or in'
  );
  console.error(
    'deliberately-namespaced attribute/class selectors (e.g. `.a-foo__bar`, `[ask-loading]`).'
  );
  process.exit(1);
}

console.log(`verify-no-globals: ok — dist/styles.css is scope-safe (${css.length} bytes)`);
