import type { ComputedRef, Ref } from 'vue';
import { createContext } from '@alikhalilll/a-ui-base';
import type { DrawerDirection } from '../types';

/**
 * Drawer context — provided by `ADrawer`, consumed by every descendant part.
 * Also used by:
 *   - `ADrawer` itself to self-detect nesting (`inject(DRAWER_CONTEXT_KEY, null)`
 *     on mount — if a parent drawer already provided, we're an inner drawer
 *     and bridge our drag events to the parent via `onNestedDrag` etc.).
 *   - `AResponsivePopover`, which uses the exported `DRAWER_CONTEXT_KEY` to
 *     pick between `DrawerRootNested`-style behavior vs. a standalone root.
 */
export interface DrawerContext {
  // State
  isOpen: ComputedRef<boolean>;
  setOpen(value: boolean): void;
  modal: ComputedRef<boolean>;
  dismissible: ComputedRef<boolean>;
  direction: ComputedRef<DrawerDirection>;
  shouldScaleBackground: ComputedRef<boolean>;
  setBackgroundColorOnScale: ComputedRef<boolean>;
  noBodyStyles: ComputedRef<boolean>;
  handleOnly: ComputedRef<boolean>;
  closeThreshold: ComputedRef<number>;
  scrollLockTimeout: ComputedRef<number>;
  nested: ComputedRef<boolean>;

  // Element refs (set by the parts as they mount)
  drawerRef: Ref<HTMLElement | null>;
  overlayRef: Ref<HTMLElement | null>;

  // IDs for aria-labelledby / describedby
  contentId: string;
  triggerId: string;

  // Drag lifecycle — content + handle call these
  onPress(event: PointerEvent): void;
  onDrag(event: PointerEvent): void;
  onRelease(event: PointerEvent): void;
  isDragging: Ref<boolean>;

  // Nested — the outer drawer exposes these; inner drawer calls them
  onNestedOpenChange(open: boolean): void;
  onNestedDrag(percentageDragged: number): void;
  onNestedRelease(open: boolean): void;
}

export const [provideDrawerContext, useDrawerContext, DRAWER_CONTEXT_KEY] =
  createContext<DrawerContext>('ADrawer');
