import { computed, nextTick, onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue';

type PresenceState = 'mounted' | 'unmountSuspended' | 'unmounted';

function getAnimationName(node?: HTMLElement | null): string {
  if (!node) return 'none';
  return getComputedStyle(node).animationName || 'none';
}

/**
 * Keep content mounted until its exit animation finishes.
 *
 * Mirrors reka-ui's state-machine so CSS `data-state="closed"` keyframes
 * actually play out instead of being yanked mid-animation. Returns
 * `isPresent`, which stays `true` across the `present → false` edge for as
 * long as an exit animation is running on the node.
 */
export function usePresence(
  present: Ref<boolean>,
  node: Ref<HTMLElement | null | undefined>
): { isPresent: ComputedRef<boolean> } {
  const state = ref<PresenceState>(present.value ? 'mounted' : 'unmounted');
  const prevAnimationName = ref<string>('none');
  const stylesRef = ref<CSSStyleDeclaration | undefined>(undefined);
  let fillModeTimeout: ReturnType<typeof setTimeout> | undefined;

  function dispatch(event: 'MOUNT' | 'UNMOUNT' | 'ANIMATION_OUT' | 'ANIMATION_END') {
    const transitions: Record<PresenceState, Partial<Record<typeof event, PresenceState>>> = {
      mounted: { UNMOUNT: 'unmounted', ANIMATION_OUT: 'unmountSuspended' },
      unmountSuspended: { MOUNT: 'mounted', ANIMATION_END: 'unmounted' },
      unmounted: { MOUNT: 'mounted' },
    };
    const next = transitions[state.value][event];
    if (next) state.value = next;
  }

  watch(
    present,
    async (currentPresent, prevPresent) => {
      if (currentPresent === prevPresent) return;
      await nextTick();
      const prev = prevAnimationName.value;
      const current = getAnimationName(node.value);
      if (currentPresent) {
        dispatch('MOUNT');
        return;
      }
      if (current === 'none' || stylesRef.value?.display === 'none') {
        dispatch('UNMOUNT');
        return;
      }
      if (prevPresent && prev !== current) {
        dispatch('ANIMATION_OUT');
      } else {
        dispatch('UNMOUNT');
      }
    },
    { immediate: true }
  );

  function handleAnimationEnd(event: AnimationEvent) {
    if (event.target !== node.value) return;
    const current = getAnimationName(node.value);
    const isCurrent = current.includes(event.animationName);
    if (isCurrent) {
      dispatch('ANIMATION_END');
      if (!present.value && node.value) {
        const previousFill = node.value.style.animationFillMode;
        node.value.style.animationFillMode = 'forwards';
        fillModeTimeout = setTimeout(() => {
          if (node.value?.style.animationFillMode === 'forwards') {
            node.value.style.animationFillMode = previousFill;
          }
        });
      }
    }
    if (current === 'none') dispatch('ANIMATION_END');
  }

  function handleAnimationStart(event: AnimationEvent) {
    if (event.target === node.value) {
      prevAnimationName.value = getAnimationName(node.value);
    }
  }

  const stop = watch(
    node,
    (newNode, _old, onCleanup) => {
      if (!newNode) {
        dispatch('ANIMATION_END');
        return;
      }
      stylesRef.value = getComputedStyle(newNode);
      newNode.addEventListener('animationstart', handleAnimationStart);
      newNode.addEventListener('animationcancel', handleAnimationEnd);
      newNode.addEventListener('animationend', handleAnimationEnd);
      onCleanup(() => {
        stylesRef.value = undefined;
        if (fillModeTimeout) clearTimeout(fillModeTimeout);
        newNode.removeEventListener('animationstart', handleAnimationStart);
        newNode.removeEventListener('animationcancel', handleAnimationEnd);
        newNode.removeEventListener('animationend', handleAnimationEnd);
      });
    },
    { immediate: true }
  );

  const stopState = watch(state, (value) => {
    prevAnimationName.value = value === 'mounted' ? getAnimationName(node.value) : 'none';
  });

  onUnmounted(() => {
    stop();
    stopState();
    if (fillModeTimeout) clearTimeout(fillModeTimeout);
  });

  const isPresent = computed(() => state.value === 'mounted' || state.value === 'unmountSuspended');

  return { isPresent };
}
