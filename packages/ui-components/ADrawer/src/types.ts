import type { HTMLAttributes } from 'vue';

export type DrawerDirection = 'top' | 'bottom' | 'left' | 'right';

/**
 * Props for {@link ADrawer} — our own drawer root (previously a wrapper
 * around `vaul-vue` + `reka-ui`'s Dialog). The shape mirrors vaul's
 * `DrawerRootProps` 1:1 so existing consumers (including our own
 * `AResponsivePopover`) keep compiling.
 */
export interface ADrawerProps {
  /** Controlled open state. Pair with `@update:open` or `v-model:open`. */
  open?: boolean;
  /** Uncontrolled initial open state. Ignored when `open` is passed. */
  defaultOpen?: boolean;
  /**
   * When `true`, dragging / outside-click / Escape dismiss the drawer.
   * @default true
   */
  dismissible?: boolean;
  /**
   * When `false`, interactions outside the drawer stay enabled (no overlay
   * capture) and Escape still closes. `AResponsivePopover` passes `false`
   * to suppress the drawer branch overlay for tooltip-style usage.
   * @default true
   */
  modal?: boolean;
  /**
   * Opt into the page-scale animation. Requires a `[data-a-drawer-wrapper]`
   * (or legacy `[data-vaul-drawer-wrapper]`) ancestor on the host page.
   * @default false
   */
  shouldScaleBackground?: boolean;
  /**
   * Tint `<body>` black during the scale animation. Ignored when
   * `shouldScaleBackground` is off or `noBodyStyles` is on.
   * @default true
   */
  setBackgroundColorOnScale?: boolean;
  /**
   * Fraction of drawer height past which release triggers close.
   * @default 0.25
   */
  closeThreshold?: number;
  /**
   * After a scroll gesture inside the drawer, drag is suppressed for this
   * many milliseconds.
   * @default 100
   */
  scrollLockTimeout?: number;
  /**
   * Explicit nested flag. When unset, nesting is auto-detected via a
   * `provide/inject` lookup against the outer `ADrawer`'s context — set
   * this only to override the detection (e.g. when the inner drawer is
   * rendered through a slot that escapes the outer drawer's component
   * subtree).
   */
  nested?: boolean;
  /**
   * Direction the drawer slides from. Only `'bottom'` is exercised in-tree
   * today; the other values are accepted for parity but less battle-tested.
   * @default 'bottom'
   */
  direction?: DrawerDirection;
  /**
   * When `true`, skip all `<body>`-level style mutations (position-fixed,
   * overflow-hidden). Our `AResponsivePopover` passes `true` because
   * `useEventScrollLock` owns scroll prevention via document-level event
   * capture, which is sticky-safe.
   * @default false
   */
  noBodyStyles?: boolean;
  /**
   * When `true`, only `<ADrawerHandle>` starts a drag — the rest of the
   * content doesn't react to pointerdown. Useful when inner content has
   * its own gestures.
   * @default false
   */
  handleOnly?: boolean;
}

export interface ADrawerEmits {
  (event: 'update:open', value: boolean): void;
}

export interface ADrawerTriggerProps {
  asChild?: boolean;
}

export interface ADrawerContentProps {
  class?: HTMLAttributes['class'];
}
export interface ADrawerContentEmits {
  (event: 'escape-key-down', nativeEvent: KeyboardEvent): void;
  (event: 'pointer-down-outside', nativeEvent: PointerEvent): void;
}

export interface ADrawerOverlayProps {
  class?: HTMLAttributes['class'];
}

export interface ADrawerHandleProps {
  class?: HTMLAttributes['class'];
}
