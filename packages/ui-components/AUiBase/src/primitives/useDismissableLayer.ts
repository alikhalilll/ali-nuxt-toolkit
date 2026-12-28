import { onBeforeUnmount, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';

export interface DismissableLayerOptions {
  /** The layer root — pointer / focus events whose target is inside are "inside". */
  element: Ref<HTMLElement | null>;
  /** Whether this layer currently participates in the dismissable stack. */
  enabled: MaybeRefOrGetter<boolean>;
  /** Called when pointerdown lands outside this element. Call `preventDefault()` to veto dismissal. */
  onPointerDownOutside?: (event: PointerEvent) => void;
  /** Called when Escape is pressed while this layer is topmost. Call `preventDefault()` to veto. */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  /** Called when focus moves outside this element. Call `preventDefault()` to veto. */
  onFocusOutside?: (event: FocusEvent) => void;
  /** Called when the layer should dismiss (none of the handlers above vetoed). */
  onDismiss?: () => void;
}

/**
 * Module-level stack of active dismissable layers in mount order. Only the
 * topmost layer processes Escape; outside-pointer is processed by every layer
 * so that a pointerdown outside *any* layer dismisses that layer in sequence
 * (innermost first, since the pointerdown event fires once per capture pass
 * and each layer decides for itself whether the target is inside it).
 */
const stack: HTMLElement[] = [];

/**
 * Minimal dismissable-layer primitive. Covers the three cases our popover /
 * drawer need: pointerdown outside, Escape, focus leaving the subtree.
 *
 * Deliberately **not** ported from reka-ui:
 * - shadow-DOM composed paths (we don't render into shadow trees)
 * - iframe focus guards (same)
 * - `disableOutsidePointerEvents` body-pointer-events acquisition — our
 *   `useEventScrollLock` already blocks wheel/touch, and modal overlays use
 *   their own full-viewport element to intercept clicks.
 */
export function useDismissableLayer(options: DismissableLayerOptions): void {
  const { element, enabled, onPointerDownOutside, onEscapeKeyDown, onFocusOutside, onDismiss } =
    options;

  function dispatchOutsidePointer(event: PointerEvent) {
    if (!toValue(enabled)) return;
    const node = element.value;
    if (!node) return;
    if (node.contains(event.target as Node)) return;
    // Only the topmost layer owns the dismiss — otherwise clicking outside a
    // nested dialog would dismiss both the dialog and an ancestor popover.
    if (stack[stack.length - 1] !== node) return;
    onPointerDownOutside?.(event);
    if (!event.defaultPrevented) onDismiss?.();
  }

  function dispatchEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    if (!toValue(enabled)) return;
    const node = element.value;
    if (!node) return;
    if (stack[stack.length - 1] !== node) return;
    onEscapeKeyDown?.(event);
    if (!event.defaultPrevented) {
      event.preventDefault();
      onDismiss?.();
    }
  }

  function dispatchFocusOutside(event: FocusEvent) {
    if (!toValue(enabled)) return;
    const node = element.value;
    if (!node) return;
    const related = event.relatedTarget as Node | null;
    // A `null` relatedTarget comes from tab-switch / element-removal in some
    // browsers — don't dismiss on that.
    if (related === null) return;
    if (node.contains(related)) return;
    if (stack[stack.length - 1] !== node) return;
    onFocusOutside?.(event);
    if (!event.defaultPrevented) onDismiss?.();
  }

  watch(
    [() => element.value, () => toValue(enabled)] as const,
    ([node, isEnabled], _prev, onCleanup) => {
      if (!node || !isEnabled) return;
      // Re-add on top: a toggle `enabled` false→true (e.g. reopen) must
      // reclaim the topmost position.
      const existing = stack.indexOf(node);
      if (existing !== -1) stack.splice(existing, 1);
      stack.push(node);

      const doc = node.ownerDocument;
      doc.addEventListener('pointerdown', dispatchOutsidePointer, true);
      doc.addEventListener('keydown', dispatchEscape);
      node.addEventListener('focusout', dispatchFocusOutside);

      onCleanup(() => {
        const idx = stack.indexOf(node);
        if (idx !== -1) stack.splice(idx, 1);
        doc.removeEventListener('pointerdown', dispatchOutsidePointer, true);
        doc.removeEventListener('keydown', dispatchEscape);
        node.removeEventListener('focusout', dispatchFocusOutside);
      });
    },
    { immediate: true, flush: 'post' }
  );

  onBeforeUnmount(() => {
    const node = element.value;
    if (!node) return;
    const idx = stack.indexOf(node);
    if (idx !== -1) stack.splice(idx, 1);
  });
}
