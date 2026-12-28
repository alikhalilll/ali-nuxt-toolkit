# ATelInput inside a modal — resolved

> **Status: resolved.** The three bugs described below (search input unable
> to receive focus, picker overlay dismissing the outer dialog, overlay
> coupled to `modal=true`) were architecturally caused by `reka-ui` being
> installed twice in the workspace — once by Nuxt UI, once transitively
> through this toolkit — producing two incompatible `Symbol`-keyed context
> spaces for `FocusScope` / `DismissableLayer` / `DrawerRoot`.
>
> The toolkit has since dropped its `reka-ui` and `vaul-vue` runtime
> dependencies entirely. `APopover` is now built on `@floating-ui/vue` with
> our own focus-scope + dismissable-layer stacks; `ADrawer` is a vaul-vue
> clone minus snap-points, with nested-drawer detection via a single
> provide/inject key (`DRAWER_CONTEXT_KEY`). There is only one of each stack
> in a given app, so a `<UModal><ATelInput/></UModal>` composition now works
> without any consumer-side workaround.
>
> The write-up below is preserved as historical context. If you're on a
> version of this package that still depends on `reka-ui` / `vaul-vue`,
> upgrading past that cutoff is the fix.

---

## Original write-up (historical)

Last confirmed: `@alikhalilll/a-tel-input@2.0.x`, consumer = Nuxt 4 + Nuxt UI 4 (reka-ui 2.11.0, vaul-vue 0.4.1).

## TL;DR

Dropping `<ATelInput>` directly into a Nuxt UI 4 `<UModal>` (or any reka-ui `Dialog`) on desktop makes the country-picker **search input unable to receive focus** — users cannot type into it. On mobile the behaviour is different (nested vaul drawer) and has its own set of problems. No MTC-side workaround is both a-11y-correct and visually equivalent to the original modal UX; the real fix is upstream in this package.

## Why this happens

### 1. Reka-ui's `FocusScope` traps focus at the `DialogContent` boundary

When `UModal` renders, reka-ui mounts a `DialogContentModal` → which activates a `FocusScope` configured with `trap-focus: true`. That scope listens on `document` for `focusin` events and, if focus moves to an element it does not `.contains(target)`, immediately re-calls `.focus()` on its scope root.

The country-picker's reka-ui `PopoverContent` is **portaled to `<body>`** (default `PopoverPortal` target), so the search input lives _outside_ the outer `DialogContent`'s subtree. Every click on the search input → focus moves to it → focusin fires on the outer scope → outer `FocusScope` yanks focus back to the dialog content root. No keystrokes land.

### 2. Reka-ui's `DialogOverlay` is conditioned on `modal=true`

Looking at `reka-ui/dist/Dialog/DialogOverlay.js`:

```js
return rootContext.modal.value ? (openBlock(), ...) : null;
```

If a consumer works around (1) by setting `:modal="false"` on `<UModal>`, the backdrop stops rendering entirely. You get focus-working but no visible overlay. The two behaviours are architecturally coupled on a single reka-ui prop.

### 3. Two separate reka-ui / vaul-vue instances

Nuxt UI 4 ships its own pinned `reka-ui@2.11.0`; `@alikhalilll/a-tel-input` lists `reka-ui: ^2.9.0` and `vaul-vue: ^0.4.0` as runtime `dependencies`. pnpm resolves them to **two separate installs** because the peer-resolution hashes differ. Each install has its own module-level state:

- `reka-ui`'s `FocusScope` stack (the mechanism that pauses an outer scope when an inner modal scope pushes)
- `reka-ui`'s `DismissableLayer` stack
- `vaul-vue`'s `DrawerRoot` provide/inject `Symbol`

This is the critical consequence: even when we switch the picker's own `AResponsivePopover` to `modal=true` so it would push a child `FocusScope`, that scope pushes onto **a-tel-input's reka-ui's stack**, not Nuxt UI's. The outer Dialog's `FocusScope` on Nuxt UI's reka-ui never sees it, never pauses, and keeps yanking focus.

Mobile variant: an outer vaul-vue `DrawerRoot` from Nuxt UI's `UDrawer` and an inner `DrawerRoot` from `a-tel-input/a-drawer` do not share the context `Symbol`, so `DrawerRootNested` cannot `inject` its parent. Setting `nested` either crashes (`"Injection Symbol(DrawerRootContext) not found"`) or the two roots race each other for scroll-lock and focus-trap.

## What has been tried (and why none of it fully works)

| Attempt                                                                                                                                                 | Outcome                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `:modal="false"` on `<UModal>`                                                                                                                          | ✅ search input gets focus. ❌ `DialogOverlay` stops rendering — no backdrop.                                                                                                                                                                                      |
| Custom teleported backdrop (`position: fixed; inset: 0; z-index < content; pointer-events: none`) + `modal=false`                                       | ✅ visible backdrop + focus works. ❌ user feedback: "the plugin should work with the built-in overlay, don't add a new one".                                                                                                                                      |
| `rekaModal=true` on `AResponsivePopover` to activate the inner `FocusScope`                                                                             | ❌ no effect because the inner reka-ui's stack is a different module instance from Nuxt UI's — outer scope never sees the inner push, keeps yanking.                                                                                                               |
| `pnpm.overrides` to force a single `reka-ui@2.11.0`                                                                                                     | ❌ broke the whole application. Nuxt UI 4's internal build has peer-resolution expectations that didn't tolerate the override cleanly.                                                                                                                             |
| `pnpm.overrides` to force a single `reka-ui@2.12.0`                                                                                                     | ❌ same outcome, incompatible with Nuxt UI 4.                                                                                                                                                                                                                      |
| `deps.alwaysBundle` in `tsdown.config.ts` to inline `reka-ui` + `vaul-vue` into `dist/index.js`                                                         | ❌ failed: workspace sub-packages (`a-popover`, `a-drawer`, `a-responsive-popover`) in `dist/` still import `reka-ui`/`vaul-vue` as externals that the ATelInput bundle can't resolve. Would need upstream changes to those packages' build configs too.           |
| `onPointerDownOutside` / `onInteractOutside` / `onFocusOutside` handlers on the outer `DialogContent` with `isAnyNestedPickerOpen()` + `preventDefault` | ✅ prevents the modal from closing when the picker closes (works, confirmed by debug logs showing `pickerOpenNow: true` → `willSwallow: true`). ❌ does NOT prevent `FocusScope`'s internal focusin yank — that path doesn't go through the public event handlers. |
| MutationObserver stamp of "nested picker currently open" + `@update:open` interception on `<UModal>` to swallow cascading closes                        | ✅ keeps modal visually stable when picker closes. ❌ required because reka-ui / vaul-vue have internal cleanup paths that trigger the outer close through non-event channels.                                                                                     |

## Failing test cases (reproducible)

Run the playground page added alongside this doc:

```bash
pnpm -C playgrounds/nuxt dev
# → open /tel-input-in-modal
```

### Desktop (viewport ≥ 768 px)

- [ ] **T-DESK-01**: Open modal, click country-picker trigger, focus the search input, try typing "US". **Expected**: search filters. **Actual**: no keystrokes register.
- [ ] **T-DESK-02**: With the picker open, click the picker overlay to close it. **Expected**: picker closes, modal remains open. **Actual**: modal also closes unless the consumer wraps `<UModal>` with a custom `@update:open` interceptor.
- [ ] **T-DESK-03**: Switch `<UModal>` to `:modal="false"`. **Expected**: still see dim backdrop. **Actual**: backdrop vanishes (reka-ui `DialogOverlay` returns `null`).

### Mobile (viewport < 768 px)

- [ ] **T-MOB-01**: Open modal (UDrawer), click country-picker trigger. **Expected**: nested drawer opens cleanly. **Actual, without `<ATelInput nested>`**: both drawers race, outer closes when inner is interacted with.
- [ ] **T-MOB-02**: Set `<ATelInput nested>`. **Expected**: vaul-vue `DrawerRootNested` finds parent `DrawerRoot` context. **Actual**: `Error: Injection Symbol(DrawerRootContext) not found` — because the two vaul-vue instances have different context Symbols.
- [ ] **T-MOB-03**: Close the inner picker drawer. **Expected**: outer modal persists. **Actual**: outer closes too.

### Other

- [ ] **T-ARIA-01**: Open picker. **Expected**: no accessibility warnings. **Actual**: console warning _"Blocked aria-hidden on an element because its descendant retained focus. Element with focus: `<button.a-country-select__trigger>`. Ancestor with aria-hidden: `<div.a-tel-input__row>`"_ — reka-ui's `useHideOthers` marks the trigger's ancestor as `aria-hidden` while the trigger retains focus.

## Workarounds that DID work for the MTC consumer

In case anyone wants to reference what we shipped in the end:

1. `:modal="false"` on `<UModal>` (sacrificed reka-ui's native overlay).
2. Teleport our own backdrop with matching styling.
3. `isAnyNestedPickerOpen()` DOM check + `@update:open` interception on `<UModal>` so reka-ui's cascading close paths don't tear down the modal when the picker closes.
4. `MutationObserver` + body-style sanitiser (`clearStuckBodyStyles`) to wipe leftover `body { pointer-events: none / overflow: hidden }` from vaul / reka LIFO teardown collisions.
5. On mobile, do NOT pass `nested` — accept the two-drawer race (inner picker opens fine; drag coordination between the two is lost but not visually catastrophic).

Full implementation of all five is in the MTC consumer app's `app/components/ui/composed/AModal/index.vue`. This is a pragmatic patch set, not a correct fix.

## Proposed upstream fix (next steps)

The root cause is **"two separate module instances of reka-ui + vaul-vue in the installed graph"**. To fix properly:

### Option A — move to `peerDependencies` (recommended)

In `@alikhalilll/a-popover`, `@alikhalilll/a-drawer`, `@alikhalilll/a-responsive-popover`, `@alikhalilll/a-tel-input`:

```diff
  "dependencies": {
-   "reka-ui": "^2.9.0",
-   "vaul-vue": "^0.4.0"
  },
+ "peerDependencies": {
+   "reka-ui": ">=2.6.0",
+   "vaul-vue": "^0.4.0"
+ }
```

This forces the consumer to provide a single `reka-ui`/`vaul-vue`. Shared module instances → shared `FocusScope` stack → `rekaModal=true` on `AResponsivePopover` actually pauses the outer Dialog's scope → search input gets focus → no custom backdrop needed → closing the picker doesn't cascade close the outer modal → mobile `DrawerRootNested` correctly injects.

Widen the range to `>=2.6.0` so Nuxt UI 4 consumers (who pin an exact 2.11.0 today) can satisfy both their pin and this range.

### Option B — complete `tsdown` bundling

Not viable as attempted. Would require propagating `deps.alwaysBundle` across every workspace sub-package build (`a-popover`, `a-drawer`, `a-responsive-popover`, `a-ui-base`) **and** ensuring their emitted `dist` has no leftover external `import 'reka-ui'` lines. Also: nested consumers of these packages would still see the duplicated code, which is wasteful.

Option A is the correct fix.

## Open questions / unknowns

1. Does `reka-ui` 2.6.0 expose all the internal context symbols a-tel-input uses, or does the floor need to be higher? Consumer-tested so far only on 2.11.0.
2. Nuxt UI 4 bumps reka-ui frequently in minor releases. Make the peer range generous (`>=2.6.0 <3`) and test against both ends of the installed range.
3. Vaul-vue's stable public API is smaller. A peer of `^0.4.0` should be safe without wider floors.
4. The accessibility warning (`aria-hidden` on focused ancestor) is a separate reka-ui issue — the team there has an open discussion about moving to `inert` instead. Not blocking for this fix.

## See also

- Repro: `playgrounds/nuxt/pages/tel-input-in-modal.vue`
- MTC consumer workaround code: `app/components/ui/composed/AModal/index.vue` in the Front-end-tenant repo (branch `feat/0016-import-bulk-students` as of 2026-12-23)
- Related reka-ui discussion: `useHideOthers` + `inert`: https://github.com/unovue/reka-ui/discussions (search "aria-hidden focused descendant")
