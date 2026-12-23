/**
 * run-component-build.ts (shared)
 *
 * The build pipeline for an `@alikhalilll/a-*` component package, run from the
 * package dir (`tsx ../../../scripts/build/run-component-build.ts`). Kept in one
 * place instead of duplicating the step sequence across every package.json.
 *
 * Why each step exists:
 *   - tsdown              — bundle every entry from the package's `exports` map to
 *                           ESM+CJS AND emit a single rolled-up `.d.ts` (+ `.d.cts`)
 *                           per entry via `dts: { vue: true }` (rolldown-plugin-dts
 *                           + vue-tsc). Components inline as `DefineComponent`; no
 *                           `.vue` token survives in any specifier.
 *   - strip-vls-wrapper   — remove the `__VLS_WithSlots` artefact `@vue/language-tools`
 *                           bakes around SFC defaults that call `defineSlots()` —
 *                           its `T & { new (): { $slots: S } }` intersection breaks
 *                           `InstanceType<typeof Comp>` in consumers.
 *   - seed-styles-css +   — copy `styles.src.css` verbatim to `dist/styles.css`,
 *     merge-sfc-styles      then append the Vue-bundled SFC `<style scoped>` block
 *                           output. No Tailwind compile step: each package's
 *                           `styles.src.css` must contain only hand-written CSS
 *                           (no `@import 'tailwindcss'`, no `@source`), and SFC
 *                           templates must use only `.a-*` BEM classes. This is
 *                           enforced by `verify-no-globals.ts` below.
 *   - verify-no-globals   — gate: fails the build if `dist/styles.css` contains
 *                           any Tailwind-style leak (`@property --tw-*`, `*` reset,
 *                           `:root` spacing anchor, unscoped non-`.a-*` classes).
 *                           Catches regressions when a dev re-adds `@apply` or an
 *                           upstream dependency starts shipping Tailwind output.
 *   - gen-web-types       — emit `web-types.json` for JetBrains IDEs.
 *   - verify-exports /    — gates: every exports path resolves to a navigable
 *     verify-go-to-def      declaration; no Volar-hostile specifier shapes
 *                           (`.d.ts` suffix, `.vue` token) leak into dist.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execa } from 'execa';

const here = path.dirname(fileURLToPath(import.meta.url));
const cwd = process.cwd();
const step = (s: string) => ['tsx', path.join(here, s)];

type Step = string[] | (() => Promise<void>);

const steps: Step[] = [
  ['rimraf', 'dist', 'web-types.json'],
  ['tsdown'],
  step('strip-vls-wrapper.ts'),
  async () => {
    // Replaces the historical `tailwindcss -i styles.src.css -o dist/styles.css`
    // step. `styles.src.css` is now plain CSS — copy it verbatim as the shell
    // for `dist/styles.css`; `inline-css-imports` inlines the upstream `@import`
    // chain so the shipped file is self-contained; `merge-sfc-styles` then
    // appends the SFC scoped blocks.
    fs.mkdirSync('dist', { recursive: true });
    const src = fs.existsSync('styles.src.css') ? fs.readFileSync('styles.src.css', 'utf8') : '';
    fs.writeFileSync('dist/styles.css', src);
    console.log(`▶ seed-dist-styles  (copied ${src.length} bytes from styles.src.css)`);
  },
  step('inline-css-imports.ts'),
  step('merge-sfc-styles.ts'),
  step('verify-no-globals.ts'),
  step('verify-css-bundle.ts'),
  step('gen-web-types.ts'),
  step('verify-exports.ts'),
  step('verify-go-to-def.ts'),
];

for (const s of steps) {
  if (typeof s === 'function') {
    await s();
  } else {
    const [bin, ...args] = s;
    console.log(`\n▶ ${bin} ${args.join(' ')}`);
    await execa(bin, args, { cwd, stdio: 'inherit', preferLocal: true });
  }
}
