import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';

/**
 * Point each `@alikhalilll/a-*` bare import at the workspace package's `src/`
 * so edits hot-reload in the playground. The package `exports` field targets
 * `dist/`, which only refreshes on rebuild. CSS imports like
 * `@alikhalilll/a-popover/styles.css` still resolve to `dist/` because the
 * regex is anchored (`$`) to the bare specifier.
 *
 * Aliases are filtered by `existsSync` so the consumer-validate script can
 * reuse this config in a tempdir. There, `../../packages/...` doesn't exist
 * (packages are installed from tarballs instead), the alias falls off, and
 * the bare specifier resolves normally via the installed package's exports.
 */
function pkgSrc(name: string): string {
  return fileURLToPath(
    new URL(`../../packages/ui-components/${name}/src/index.ts`, import.meta.url)
  );
}

const workspaceAliases = [
  { find: /^@alikhalilll\/a-ui-base$/, replacement: pkgSrc('AUiBase') },
  { find: /^@alikhalilll\/a-popover$/, replacement: pkgSrc('APopover') },
  { find: /^@alikhalilll\/a-drawer$/, replacement: pkgSrc('ADrawer') },
  { find: /^@alikhalilll\/a-responsive-popover$/, replacement: pkgSrc('AResponsivePopover') },
  { find: /^@alikhalilll\/a-input$/, replacement: pkgSrc('AInput') },
  { find: /^@alikhalilll\/a-tel-input$/, replacement: pkgSrc('ATelInput') },
  { find: /^@alikhalilll\/a-ghost-skeleton$/, replacement: pkgSrc('AGhostSkeleton') },
].filter((alias) => existsSync(alias.replacement));

export default defineNuxtConfig({
  compatibilityDate: '2026-04-01',
  srcDir: '.',
  css: [
    // Tokens (--ak-ui-*) are bundled into each component's styles.css now, so
    // any single component import drops them onto :root. No separate token import.
    '@alikhalilll/a-popover/styles.css',
    '@alikhalilll/a-drawer/styles.css',
    '@alikhalilll/a-responsive-popover/styles.css',
    '@alikhalilll/a-input/styles.css',
    '@alikhalilll/a-tel-input/styles.css',
    '@alikhalilll/a-ghost-skeleton/styles.css',
    '~/assets/main.css',
  ],
  app: {
    head: {
      htmlAttrs: { class: 'dark' },
    },
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: workspaceAliases,
    },
  },
  modules: [
    '@alikhalilll/nuxt-api-provider',
    '@alikhalilll/nuxt-crypto',
    '@alikhalilll/nuxt-auto-middleware',
    // UI auto-import: `<ATelInput>` / `<APopover>` / etc. resolve without
    // explicit `import` statements in <script setup>. Each component package
    // ships its own Nuxt module, so a page using only `<ATelInput>` still ships
    // only that component's chunk.
    '@alikhalilll/a-input/nuxt',
    '@alikhalilll/a-popover/nuxt',
    '@alikhalilll/a-drawer/nuxt',
    '@alikhalilll/a-responsive-popover/nuxt',
    '@alikhalilll/a-tel-input/nuxt',
    '@alikhalilll/a-ghost-skeleton/nuxt',
  ],
  apiProvider: {
    baseURL: 'https://dummyjson.com',
    provideName: '$apiProvider',
    defaultTimeoutMs: 10_000,
    retry: { attempts: 1, delayMs: 200 },
  },
  crypto: {
    passphrase: process.env.NUXT_ENCRYPTION_PASSPHRASE ?? 'dev-only-passphrase',
    provideName: '$crypto',
    iterations: 10_000,
  },
  runtimeConfig: {
    cryptoFingerprintSalt: process.env.NUXT_CRYPTO_FINGERPRINT_SALT ?? 'dev-only-fingerprint-salt',
  },
  autoMiddleware: {
    groups: {
      auth: ['auth'],
      adminOnly: ['auth', 'verify-role', 'require-admin'],
    },
    rules: [
      { layouts: ['default'], middlewares: ['log-activity'] },
      { layouts: ['dashboard', 'dashboard/*'], middlewares: ['@auth'] },
      { layouts: ['admin'], middlewares: ['@adminOnly'] },
    ],
    debug: true,
  },
});
