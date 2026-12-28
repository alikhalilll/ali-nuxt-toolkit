import type { HTMLAttributes } from 'vue';

export type PopoverSide = 'top' | 'right' | 'bottom' | 'left';
export type PopoverAlign = 'start' | 'center' | 'end';

/**
 * Props for the {@link APopover} root. Declared as an `interface` (not a type
 * alias) so consumers can declaration-merge to layer custom props later
 * without a breaking export rename.
 */
export interface APopoverProps {
  /** Controlled open state. Pair with `@update:open` or `v-model:open`. */
  open?: boolean;
  /** Uncontrolled initial open state. Ignored when `open` is passed. */
  defaultOpen?: boolean;
  /**
   * When true the popover traps focus inside its content and closes on clicks
   * outside / Escape. Pair with `APopoverContent :overlay` for a full modal.
   * @default true
   */
  modal?: boolean;
}

export interface APopoverEmits {
  (event: 'update:open', value: boolean): void;
}

export interface APopoverTriggerProps {
  /** Merge trigger props onto the single slot child instead of rendering a wrapper button. */
  asChild?: boolean;
}

export interface APopoverContentProps {
  class?: HTMLAttributes['class'];
  /** Preferred side of the trigger. Flips to fit viewport. @default "bottom" */
  side?: PopoverSide;
  /** Preferred alignment against the trigger. @default "center" */
  align?: PopoverAlign;
  /** Distance in px from the trigger on the main axis. @default 4 */
  sideOffset?: number;
  /** Offset in px along the alignment axis. @default 0 */
  alignOffset?: number;
  /** Disable viewport-collision avoidance (flip + shift). @default true (enabled) */
  avoidCollisions?: boolean;
  /**
   * Dim the viewport behind the popover and block interaction with the page.
   * Pair with `modal` for the full modal behavior.
   */
  overlay?: boolean;
  overlayClass?: HTMLAttributes['class'];
  /**
   * When true, block page scroll while the overlay is mounted.
   *
   * Sticky-safe: implemented via document-level event capture (`useEventScrollLock`),
   * not `body { overflow: hidden }`. The host page's `position: sticky` elements stay
   * in place and the page scrollbar stays visible (no width shift).
   */
  overlayLockScroll?: boolean;
}

export interface APopoverContentEmits {
  /** Fired after floating-ui has placed the content (first time + every reposition). */
  (event: 'placed'): void;
}

/**
 * Props for {@link APopoverOverlay} — the optional dim layer behind a popover.
 * Wrapper-only (no upstream parent), so the shape is defined entirely here.
 */
export interface APopoverOverlayProps {
  class?: HTMLAttributes['class'];
  /** See {@link APopoverContentProps.overlayLockScroll}. */
  lockScroll?: boolean;
}
