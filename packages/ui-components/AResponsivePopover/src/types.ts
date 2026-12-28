export type ScrollLockMode = 'events' | 'body' | 'none';

export interface AResponsivePopoverProps {
  /** CSS media query for the desktop break. Below this width we render a vaul drawer. */
  breakpoint?: string;
  /**
   * @deprecated prefer `scrollLock`. Kept for back-compat: `modal=false` is a shorthand
   * for `scrollLock="none"` (tooltip-style popover). `modal=true` (default) defers to
   * `scrollLock`, which controls how page scroll is blocked.
   */
  modal?: boolean;
  /**
   * How page scroll is blocked while the popover (desktop) or drawer (mobile) is open.
   * Both modes that *do* lock are sticky-safe — page-level `position: sticky` elements
   * (headers, TOC bars, in-page rails) keep working in either:
   *
   * - `'events'` (default) — wheel / touch / keyboard intercepted at document capture.
   *   Page scrollbar stays visible, the picker's own inner list still scrolls, and
   *   `ADrawer`'s pointer-based drag-to-dismiss is unaffected.
   * - `'body'` — also event-based now (the legacy `body { overflow: hidden }` mutation
   *   was retired because it killed sticky positioning on the host page). Kept as a
   *   distinct value for back-compat; behaviour matches `'events'`. Prefer `'events'`
   *   in new code.
   * - `'none'` — no page-scroll lock at all.
   *
   * The same mode applies to both the desktop popover and the mobile drawer.
   */
  scrollLock?: ScrollLockMode;
  /**
   * Force the drawer ("bottom sheet") branch regardless of viewport width. Bypasses
   * the `breakpoint` media query so desktops also render the drawer — useful for
   * pickers that should always feel modal on touch + desktop alike (e.g. country
   * pickers inside a primarily-mobile flow). Default `false`.
   *
   * When the drawer branch is picked, nesting inside another `ADrawer` is detected
   * automatically via a provide/inject lookup against the outer drawer's context
   * (`DRAWER_CONTEXT_KEY`), so consumers never have to opt in — the inner drawer
   * bridges its drag events to the outer drawer whenever an outer `ADrawer` is in
   * scope.
   */
  forceBottomSheet?: boolean;
  /**
   * Explicit escape hatch for the nested-drawer detection. Vue's provide/inject
   * for slotted content follows the slot-content owner — not the component that
   * renders `<slot />`. So when the responsive popover sits inside another
   * component's default slot (e.g. `<AModal><ATelInput /></AModal>`), the inject
   * lookup never reaches the outer `ADrawer` and the inner drawer silently
   * fails to bridge drag events to the outer one.
   *
   * Pass `nested` explicitly from the consumer when the responsive popover
   * is rendered through a slot. Leave `undefined` to fall through to the
   * auto-detect (correct for the normal "direct descendant" case).
   */
  nested?: boolean;
}

/**
 * Emit map for {@link AResponsivePopover}. `update:open` is the `v-model:open`.
 */
export type AResponsivePopoverEmits = {
  'update:open': [value: boolean | undefined];
};

/**
 * Slot prop shape for {@link AResponsivePopover}. The default slot receives
 * `isDesktop` so consumers can branch content on the active breakpoint without
 * a separate `useMediaQuery` call.
 */
export interface AResponsivePopoverSlots {
  default?: (props: { isDesktop: boolean }) => unknown;
}
