# @alikhalilll/a-tel-input

## 3.0.1

### Patch Changes

- [`e7feb06`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/e7feb06a0174310ac190165ea9468b873b94d8a5) - Release @alikhalilll/a-tel-input@3.0.1

  ### @alikhalilll/a-tel-input (3.0.0 → 3.0.1)

  _No source changes since `@alikhalilll/a-tel-input@3.0.0`. Release prepped for coordination with other packages in this batch._

## 3.0.0

### Major Changes

- [#88](https://github.com/alikhalilll/ali-nuxt-toolkit/pull/88) [`4873aaf`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/4873aafaad8a897c5645db690fbfc6dc5cd7a2b8) Thanks [@alikhalilll](https://github.com/alikhalilll)! - Drop `reka-ui` and `vaul-vue` runtime dependencies across the UI toolkit.
  Every popover / drawer / responsive-popover / tel-input behavior is now
  built on primitives owned in this workspace, so an app can have exactly one
  focus-scope stack, one dismissable-layer stack, and one drawer context
  regardless of what other UI libraries it pulls in.
  - **`@alikhalilll/a-popover`** — rewritten on `@floating-ui/vue` with our own
    portal, focus-scope, dismissable-layer, and presence primitives. Exposes
    `--a-popover-content-available-height` (previously `--reka-popover-…`) on
    the floating element; callers that used the old var must rename to the
    new one. Public component names and prop shapes are unchanged.
  - **`@alikhalilll/a-drawer`** — ground-up port of vaul-vue's drag controller
    (pointer-based drag, scroll-vs-drag arbitration, rubber-band wrong-
    direction drag, `shouldScaleBackground`, nested drawers). Snap-points
    dropped (no in-tree consumers). New `ADrawerHandle` component for the
    `handleOnly: true` path. Nested detection via a single
    `DRAWER_CONTEXT_KEY` provide/inject key. Public prop shape mirrors vaul
    1:1 so direct consumers don't need code changes.
  - **`@alikhalilll/a-responsive-popover`** — dropped the `rekaModal` workaround
    and the component-name walk for `'DrawerRoot'`. Nested-drawer detection
    now uses `inject(DRAWER_CONTEXT_KEY, null)` from `@alikhalilll/a-drawer`.
    The `nested` prop remains the explicit escape hatch for slot-content
    ancestry.
  - **`@alikhalilll/a-tel-input`** — removed `reka-ui` + `vaul-vue` from
    `dependencies` and bundle externals. `ACountrySelect`'s picker-max-height
    now reads `--a-popover-content-available-height` instead of the
    reka-prefixed var.

  Resolves the modal-nesting bug documented in `ATelInput/docs/modal-nesting.md`
  (duplicate reka-ui installs causing incompatible focus-scope stacks); that
  doc is kept as historical context with a resolved banner on top.

- [`3813026`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/3813026f9b43c6c1731c0964c7d654a45bec343f) - Release @alikhalilll/a-tel-input@3.0.0

## 2.0.0

### Major Changes

- [`1002b9d`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/1002b9de01638a698e29757a595ba8ee9f1ce06a) - Release @alikhalilll/a-tel-input@2.0.0, @alikhalilll/a-ghost-skeleton@3.0.0

## 1.4.9

### Patch Changes

- [`0b9a810`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/0b9a810a9304ed43669eb265c858d81929ab57df) - Release @alikhalilll/a-tel-input@1.4.9

- [`291e31c`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/291e31c2b6dd209fb8eebae2cd611e8e08b92649) - Release @alikhalilll/a-tel-input@1.4.9

## 1.4.8

### Patch Changes

- [`8b79735`](https://github.com/alikhalilll/ali-nuxt-toolkit/commit/8b79735e11a3ee9b291f0f4666c751d1b2a10680) - Release @alikhalilll/a-tel-input@1.4.8
