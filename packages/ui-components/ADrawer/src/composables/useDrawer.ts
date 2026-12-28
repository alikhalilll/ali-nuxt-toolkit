import { ref, watchEffect, type ComputedRef, type Ref } from 'vue';
import { dampenValue, getTranslate, isVertical, setStyle, resetStyle } from './drawerHelpers';
import {
  BORDER_RADIUS,
  DRAG_CLASS,
  NESTED_DISPLACEMENT,
  TRANSITION_DURATION_S,
  TRANSITION_EASE,
  VELOCITY_THRESHOLD,
  WINDOW_TOP_OFFSET,
} from './drawerConstants';
import type { DrawerDirection } from '../types';
import type { DrawerContext } from './useDrawerContext';

export interface UseDrawerOptions {
  isOpen: ComputedRef<boolean>;
  setOpen: (value: boolean) => void;
  modal: ComputedRef<boolean>;
  dismissible: ComputedRef<boolean>;
  direction: ComputedRef<DrawerDirection>;
  shouldScaleBackground: ComputedRef<boolean>;
  setBackgroundColorOnScale: ComputedRef<boolean>;
  noBodyStyles: ComputedRef<boolean>;
  closeThreshold: ComputedRef<number>;
  scrollLockTimeout: ComputedRef<number>;
  nested: ComputedRef<boolean>;
  parent: DrawerContext | null;
  drawerRef: Ref<HTMLElement | null>;
  overlayRef: Ref<HTMLElement | null>;
}

/**
 * Port of vaul-vue's `useDrawer` controller (controls.ts) minus snap points,
 * minus iOS position-fixed body mutations (our consumers all pass
 * `noBodyStyles: true` and own scroll prevention via `useEventScrollLock`).
 *
 * Preserves the two behaviors that trip up naive clones:
 *   - **Scroll-vs-drag arbitration** (`shouldDrag`). Walks parents looking
 *     for a scrollable container; if one is not at `scrollTop === 0`, let
 *     the browser scroll instead of starting a drag. After any scroll
 *     attempt, drag is suppressed for `scrollLockTimeout` ms.
 *   - **Rubber-band wrong-direction drag** (`dampenValue`). Swiping away
 *     from the close direction produces visible resistance instead of
 *     unbounded translation.
 */
export function useDrawer(options: UseDrawerOptions) {
  const {
    isOpen,
    setOpen,
    modal,
    dismissible,
    direction,
    shouldScaleBackground,
    setBackgroundColorOnScale,
    noBodyStyles,
    closeThreshold,
    scrollLockTimeout,
    nested,
    parent,
    drawerRef,
    overlayRef,
  } = options;

  const isDragging = ref(false);
  const dragStartTime = ref<Date | null>(null);
  const dragEndTime = ref<Date | null>(null);
  const openTime = ref<Date | null>(null);
  const lastTimeDragPrevented = ref<Date | null>(null);
  const isAllowedToDrag = ref(false);
  const pointerStart = ref(0);
  // Rolling window of recent pointer samples. Velocity is computed from the
  // last ~RECENT_WINDOW_MS ms of motion so a flick-down-then-drag-up gesture
  // measures the "drag-up" velocity (not the stale "flick-down"), which is
  // what the user actually intended at the moment of release.
  const recentMoves = ref<Array<{ t: number; pos: number }>>([]);
  const RECENT_WINDOW_MS = 150;

  const nestedTimer = ref<number | null>(null);
  const scaleCleanupId = ref<number | null>(null);
  const initialBodyBackground = ref<string | null>(null);

  function getScale(): number {
    return (window.innerWidth - WINDOW_TOP_OFFSET) / window.innerWidth;
  }

  function findWrapper(): HTMLElement | null {
    return (
      (document.querySelector('[data-vaul-drawer-wrapper]') as HTMLElement | null) ||
      (document.querySelector('[data-a-drawer-wrapper]') as HTMLElement | null) ||
      null
    );
  }

  // --- scroll-vs-drag gate ------------------------------------------------
  function shouldDrag(target: EventTarget | null, isDraggingInDirection: boolean): boolean {
    if (!target || !(target instanceof HTMLElement)) return false;
    let element: HTMLElement | null = target;
    const highlighted = window.getSelection()?.toString();
    const swipeAmount = drawerRef.value ? getTranslate(drawerRef.value, direction.value) : null;
    const now = new Date();

    // Opt-out escape hatch for inner widgets that mustn't start a drag.
    if (element.hasAttribute('data-vaul-no-drag') || element.closest('[data-vaul-no-drag]')) {
      return false;
    }

    // Horizontal drawers always drag — scroll arbitration applies vertically.
    if (direction.value === 'left' || direction.value === 'right') return true;

    // Suppress drag during the opening animation (500ms).
    if (openTime.value && now.getTime() - openTime.value.getTime() < 500) {
      return false;
    }

    // Already past the first drag frame — stay in drag mode.
    if (swipeAmount !== null) {
      if (direction.value === 'bottom' ? swipeAmount > 0 : swipeAmount < 0) return true;
    }

    // Don't drag over a text selection.
    if (highlighted && highlighted.length > 0) return false;

    // Cooldown after a scroll event — drag suppressed for `scrollLockTimeout`.
    if (
      lastTimeDragPrevented.value &&
      now.getTime() - lastTimeDragPrevented.value.getTime() < scrollLockTimeout.value &&
      swipeAmount === 0
    ) {
      lastTimeDragPrevented.value = now;
      return false;
    }

    // Going AWAY from the close direction — rubber-band, not drag-to-close.
    if (isDraggingInDirection) {
      lastTimeDragPrevented.value = now;
      return false;
    }

    // Walk parents up to (and including) the drawer boundary. If any scrollable
    // ancestor INSIDE the drawer is not at scrollTop===0, the user is scrolling
    // content and we must not start a drag. Stop at `drawerRef.value` — vaul's
    // original logic kept walking into `<body>`/`<html>`, so any page that had
    // been scrolled at all would reject every drag because `scrollTop !== 0` on
    // the document. Page-level scroll state is irrelevant to dragging the
    // drawer itself.
    while (element) {
      if (element.scrollHeight > element.clientHeight) {
        if (element.scrollTop !== 0) {
          lastTimeDragPrevented.value = new Date();
          return false;
        }
        if (element.getAttribute('role') === 'dialog') return true;
      }
      if (element === drawerRef.value) break;
      element = element.parentElement;
    }
    return true;
  }

  // --- press --------------------------------------------------------------
  function onPress(event: PointerEvent) {
    if (!dismissible.value) return;
    if (!drawerRef.value || !drawerRef.value.contains(event.target as Node)) return;
    isDragging.value = true;
    dragStartTime.value = new Date();
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    pointerStart.value = isVertical(direction.value) ? event.clientY : event.clientX;
    recentMoves.value = [{ t: performance.now(), pos: pointerStart.value }];
  }

  // --- drag ---------------------------------------------------------------
  function onDrag(event: PointerEvent) {
    if (!drawerRef.value || !isDragging.value) return;

    const dirMult = direction.value === 'bottom' || direction.value === 'right' ? 1 : -1;
    const dragged =
      (pointerStart.value - (isVertical(direction.value) ? event.clientY : event.clientX)) *
      dirMult;
    const isDraggingInDirection = dragged > 0;
    const absDragged = Math.abs(dragged);
    const height = drawerRef.value.getBoundingClientRect().height || 1;
    const percentageDragged = absDragged / height;

    if (!isAllowedToDrag.value && !shouldDrag(event.target, isDraggingInDirection)) {
      return;
    }
    isAllowedToDrag.value = true;
    drawerRef.value.classList.add(DRAG_CLASS);
    setStyle(drawerRef.value, { transition: 'none' });
    setStyle(overlayRef.value, { transition: 'none' });

    // Sample pointer position into the rolling window for velocity.
    const now = performance.now();
    const pos = isVertical(direction.value) ? event.clientY : event.clientX;
    recentMoves.value.push({ t: now, pos });
    const cutoff = now - RECENT_WINDOW_MS;
    while (recentMoves.value.length > 2 && recentMoves.value[0].t < cutoff) {
      recentMoves.value.shift();
    }

    // Wrong-direction drag — rubber-band, don't move toward open past zero.
    if (isDraggingInDirection) {
      const dampened = dampenValue(dragged);
      const translate = Math.min(dampened * -1, 0) * dirMult;
      setStyle(drawerRef.value, {
        transform: isVertical(direction.value)
          ? `translate3d(0, ${translate}px, 0)`
          : `translate3d(${translate}px, 0, 0)`,
      });
      return;
    }

    // Fading overlay tracks the drag percentage.
    const opacity = 1 - percentageDragged;
    setStyle(overlayRef.value, { opacity: `${opacity}`, transition: 'none' }, true);

    // Scale the page wrapper if the consumer opted in.
    const wrapper = findWrapper();
    if (wrapper && shouldScaleBackground.value) {
      const scale = Math.min(getScale() + percentageDragged * (1 - getScale()), 1);
      const radius = 8 - percentageDragged * 8;
      const translateWrapper = Math.max(0, 14 - percentageDragged * 14);
      setStyle(
        wrapper,
        {
          borderRadius: `${radius}px`,
          transform: isVertical(direction.value)
            ? `scale(${scale}) translate3d(0, ${translateWrapper}px, 0)`
            : `scale(${scale}) translate3d(${translateWrapper}px, 0, 0)`,
          transition: 'none',
        },
        true
      );
    }

    // Translate the drawer itself.
    const translateValue = absDragged * dirMult;
    setStyle(drawerRef.value, {
      transform: isVertical(direction.value)
        ? `translate3d(0, ${translateValue}px, 0)`
        : `translate3d(${translateValue}px, 0, 0)`,
    });

    // Bridge to parent drawer (nested): parent shrinks inversely.
    if (parent) parent.onNestedDrag(percentageDragged);
  }

  // --- release ------------------------------------------------------------
  function resetDrawer() {
    if (!drawerRef.value) return;
    const currentSwipe = getTranslate(drawerRef.value, direction.value);
    setStyle(drawerRef.value, {
      transform: 'translate3d(0, 0, 0)',
      transition: `transform ${TRANSITION_DURATION_S}s cubic-bezier(${TRANSITION_EASE.join(',')})`,
    });
    setStyle(overlayRef.value, {
      transition: `opacity ${TRANSITION_DURATION_S}s cubic-bezier(${TRANSITION_EASE.join(',')})`,
      opacity: '1',
    });

    if (shouldScaleBackground.value && currentSwipe && currentSwipe > 0 && isOpen.value) {
      const wrapper = findWrapper();
      if (wrapper) {
        setStyle(
          wrapper,
          {
            borderRadius: `${BORDER_RADIUS}px`,
            overflow: 'hidden',
            ...(isVertical(direction.value)
              ? {
                  transform: `scale(${getScale()}) translate3d(0, calc(env(safe-area-inset-top) + 14px), 0)`,
                  transformOrigin: 'top',
                }
              : {
                  transform: `scale(${getScale()}) translate3d(calc(env(safe-area-inset-top) + 14px), 0, 0)`,
                  transformOrigin: 'left',
                }),
            transitionProperty: 'transform, border-radius',
            transitionDuration: `${TRANSITION_DURATION_S}s`,
            transitionTimingFunction: `cubic-bezier(${TRANSITION_EASE.join(',')})`,
          },
          true
        );
      }
    }
  }

  function closeDrawer() {
    setOpen(false);
  }

  function onRelease(event: PointerEvent) {
    if (!isDragging.value || !drawerRef.value) return;
    drawerRef.value.classList.remove(DRAG_CLASS);
    isAllowedToDrag.value = false;
    isDragging.value = false;
    dragEndTime.value = new Date();

    const swipeAmount = getTranslate(drawerRef.value, direction.value);
    if (!shouldDrag(event.target, false) || !swipeAmount || Number.isNaN(swipeAmount)) {
      if (parent) parent.onNestedRelease(true);
      return;
    }
    if (dragStartTime.value === null) return;

    const moved =
      pointerStart.value - (isVertical(direction.value) ? event.clientY : event.clientX);

    // Wrong-direction release — net ended above the press point. Snap back open.
    const wrongDirection =
      direction.value === 'bottom' || direction.value === 'right' ? moved > 0 : moved < 0;
    if (wrongDirection) {
      resetDrawer();
      if (parent) parent.onNestedRelease(true);
      return;
    }

    // Velocity is computed from the rolling window of recent samples, NOT the
    // full press-to-release. A "drag down fast, pull up slow" gesture has a
    // huge total displacement but its RECENT motion is slow + reversing — if
    // we used total/elapsed the gesture would close against the user's intent.
    const samples = recentMoves.value;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const windowDelta = first && last ? first.pos - last.pos : 0;
    const windowElapsed = first && last ? Math.max(last.t - first.t, 1) : 1;
    const velocity = Math.abs(windowDelta) / windowElapsed;
    const closeAxisSign = direction.value === 'bottom' || direction.value === 'right' ? -1 : 1;
    const recentlyMovingTowardClose = windowDelta * closeAxisSign > 0;

    // If the user's last motion was moving AWAY from close (toward open), snap
    // back open regardless of how far down they went earlier — their intent
    // on release was to cancel the dismiss.
    if (!recentlyMovingTowardClose && velocity > 0.05) {
      resetDrawer();
      if (parent) parent.onNestedRelease(true);
      return;
    }

    if (recentlyMovingTowardClose && velocity > VELOCITY_THRESHOLD) {
      closeDrawer();
      if (parent) parent.onNestedRelease(false);
      return;
    }

    const visibleHeight = Math.min(
      drawerRef.value.getBoundingClientRect().height ?? 0,
      window.innerHeight
    );
    if (swipeAmount >= visibleHeight * closeThreshold.value) {
      closeDrawer();
      if (parent) parent.onNestedRelease(false);
      return;
    }

    resetDrawer();
    if (parent) parent.onNestedRelease(true);
  }

  // --- nested (parent → inner reports its drag here) ----------------------
  function onNestedOpenChange(open: boolean) {
    const scale = open ? (window.innerWidth - NESTED_DISPLACEMENT) / window.innerWidth : 1;
    const y = open ? -NESTED_DISPLACEMENT : 0;
    if (nestedTimer.value) window.clearTimeout(nestedTimer.value);
    setStyle(drawerRef.value, {
      transition: `transform ${TRANSITION_DURATION_S}s cubic-bezier(${TRANSITION_EASE.join(',')})`,
      transform: `scale(${scale}) translate3d(0, ${y}px, 0)`,
    });
    if (!open && drawerRef.value) {
      nestedTimer.value = window.setTimeout(() => {
        if (!drawerRef.value) return;
        const translate = getTranslate(drawerRef.value, direction.value) ?? 0;
        setStyle(drawerRef.value, {
          transition: 'none',
          transform: isVertical(direction.value)
            ? `translate3d(0, ${translate}px, 0)`
            : `translate3d(${translate}px, 0, 0)`,
        });
      }, TRANSITION_DURATION_S * 1000);
    }
  }

  function onNestedDrag(percentageDragged: number) {
    if (percentageDragged < 0) return;
    const initialDim = isVertical(direction.value) ? window.innerHeight : window.innerWidth;
    const initialScale = (initialDim - NESTED_DISPLACEMENT) / initialDim;
    const newScale = initialScale + percentageDragged * (1 - initialScale);
    const newTranslate = -NESTED_DISPLACEMENT + percentageDragged * NESTED_DISPLACEMENT;
    setStyle(drawerRef.value, {
      transform: isVertical(direction.value)
        ? `scale(${newScale}) translate3d(0, ${newTranslate}px, 0)`
        : `scale(${newScale}) translate3d(${newTranslate}px, 0, 0)`,
      transition: 'none',
    });
  }

  function onNestedRelease(open: boolean) {
    const dim = isVertical(direction.value) ? window.innerHeight : window.innerWidth;
    const scale = open ? (dim - NESTED_DISPLACEMENT) / dim : 1;
    const translate = open ? -NESTED_DISPLACEMENT : 0;
    if (open) {
      setStyle(drawerRef.value, {
        transition: `transform ${TRANSITION_DURATION_S}s cubic-bezier(${TRANSITION_EASE.join(',')})`,
        transform: isVertical(direction.value)
          ? `scale(${scale}) translate3d(0, ${translate}px, 0)`
          : `scale(${scale}) translate3d(${translate}px, 0, 0)`,
      });
    }
  }

  // --- scale-background lifecycle ----------------------------------------
  watchEffect((onCleanup) => {
    if (!isOpen.value || !shouldScaleBackground.value || nested.value) return;
    if (typeof document === 'undefined') return;
    if (scaleCleanupId.value) window.clearTimeout(scaleCleanupId.value);
    const wrapper = findWrapper();
    if (!wrapper) return;

    const prevBackground = document.body.style.backgroundColor;
    initialBodyBackground.value = prevBackground;
    if (setBackgroundColorOnScale.value && !noBodyStyles.value) {
      document.body.style.background = 'black';
    }

    setStyle(wrapper, {
      transformOrigin: isVertical(direction.value) ? 'top' : 'left',
      transitionProperty: 'transform, border-radius',
      transitionDuration: `${TRANSITION_DURATION_S}s`,
      transitionTimingFunction: `cubic-bezier(${TRANSITION_EASE.join(',')})`,
      borderRadius: `${BORDER_RADIUS}px`,
      overflow: 'hidden',
      transform: isVertical(direction.value)
        ? `scale(${getScale()}) translate3d(0, calc(env(safe-area-inset-top) + 14px), 0)`
        : `scale(${getScale()}) translate3d(calc(env(safe-area-inset-top) + 14px), 0, 0)`,
    });

    onCleanup(() => {
      resetStyle(wrapper);
      scaleCleanupId.value = window.setTimeout(() => {
        if (initialBodyBackground.value) {
          document.body.style.background = initialBodyBackground.value;
        } else {
          document.body.style.removeProperty('background');
        }
      }, TRANSITION_DURATION_S * 1000);
    });
  });

  // Track openTime so `shouldDrag` can gate drag during the 500ms enter.
  watchEffect(() => {
    if (isOpen.value) openTime.value = new Date();
  });

  // Bridge: report our open-change to the parent (inner drawer only).
  watchEffect(() => {
    if (parent) parent.onNestedOpenChange(isOpen.value);
  });

  return {
    isDragging,
    onPress,
    onDrag,
    onRelease,
    onNestedOpenChange,
    onNestedDrag,
    onNestedRelease,
  };
}
