<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  Portal,
  cn,
  useDismissableLayer,
  useFocusScope,
  usePresence,
} from '@alikhalilll/a-ui-base';
import ADrawerOverlay from './ADrawerOverlay.vue';
import { useDrawerContext } from '../composables/useDrawerContext';
import type { ADrawerContentProps, ADrawerContentEmits } from '../types';

defineOptions({ inheritAttrs: false });
const props = defineProps<ADrawerContentProps>();
const emits = defineEmits<ADrawerContentEmits>();
const ctx = useDrawerContext();

// Mount through exit animation so slide-out keyframes play — vaul relied on
// reka Dialog's Presence for this; we do it ourselves.
const { isPresent } = usePresence(
  computed(() => ctx.isOpen.value),
  ctx.drawerRef
);
const dataState = computed(() => (ctx.isOpen.value ? 'open' : 'closed'));

function onPointerDown(event: PointerEvent) {
  if (ctx.handleOnly.value) return;
  ctx.onPress(event);
}
function onPointerMove(event: PointerEvent) {
  if (ctx.handleOnly.value) return;
  ctx.onDrag(event);
}
function onPointerUp(event: PointerEvent) {
  ctx.onRelease(event);
}

/**
 * Reactive gate for the enter animation. Flipped `true` once the initial
 * slide-in finishes (or after a 600ms fallback) and wired into the class
 * binding so Vue's class patcher doesn't wipe it on re-renders. Reset back
 * to `false` on every open edge so the second-and-later open still plays
 * the slide-in — the inner div unmounts on close, but `ADrawerContent`
 * itself stays mounted (its parent keeps `<ADrawer>` rendered), so this
 * ref persists across open/close cycles unless we reset it ourselves.
 *
 * Why not `classList.add` on the DOM: Vue 3's `patchClass` sets
 * `el.className = <computed>` on every class-binding diff. Any externally
 * added class is clobbered the next time Vue reconciles the `:class`
 * binding — which can happen mid-drag from any reactive read. The gate
 * must live in the binding itself to survive reconciliation.
 */
const hasEntered = ref(false);
function onAnimationEnd(event: AnimationEvent) {
  if (event.animationName === 'a-drawer-in') hasEntered.value = true;
}
function onAnimationCancel(event: AnimationEvent) {
  if (event.animationName === 'a-drawer-in') hasEntered.value = true;
}

// `flush: 'pre'` runs this before Vue flushes the DOM update that mounts
// the drawer div, so the div's first paint has `hasEntered === false` and
// the CSS enter rule wins over the `animation: none` override.
watch(
  () => ctx.isOpen.value,
  (open, prevOpen) => {
    if (open && !prevOpen) hasEntered.value = false;
  },
  { flush: 'pre' }
);

watch(
  () => ctx.drawerRef.value,
  (el, _old, onCleanup) => {
    if (!el) return;
    const id = setTimeout(() => {
      hasEntered.value = true;
    }, 600);
    onCleanup(() => clearTimeout(id));
  }
);

// Focus trap (modal only) + dismissable layer. On close via Escape /
// outside-click, dispatch an event the consumer can `.prevent` (mirrors vaul's
// `escape-key-down` / `pointer-down-outside` emits that our existing CSS +
// callers may listen for).
useFocusScope({
  element: ctx.drawerRef,
  trapped: computed(() => ctx.modal.value && ctx.isOpen.value),
  loop: true,
  onUnmountAutoFocus(event) {
    if (event.defaultPrevented) return;
    const trigger = document.getElementById(ctx.triggerId);
    if (trigger instanceof HTMLElement) {
      event.preventDefault();
      trigger.focus({ preventScroll: true });
    }
  },
});

useDismissableLayer({
  element: ctx.drawerRef,
  enabled: computed(() => ctx.isOpen.value),
  onEscapeKeyDown(nativeEvent) {
    emits('escape-key-down', nativeEvent);
    if (!ctx.dismissible.value) nativeEvent.preventDefault();
  },
  onPointerDownOutside(nativeEvent) {
    emits('pointer-down-outside', nativeEvent);
    if (!ctx.modal.value || !ctx.dismissible.value) nativeEvent.preventDefault();
  },
  onDismiss() {
    ctx.setOpen(false);
  },
});
</script>

<template>
  <Portal>
    <ADrawerOverlay v-if="ctx.modal.value" />
    <div
      v-if="isPresent"
      :id="ctx.contentId"
      :ref="(el: unknown) => (ctx.drawerRef.value = el as HTMLElement | null)"
      role="dialog"
      :aria-modal="ctx.modal.value ? 'true' : undefined"
      :data-state="dataState"
      :data-vaul-drawer="''"
      :data-vaul-drawer-direction="ctx.direction.value"
      data-slot="drawer-content"
      tabindex="-1"
      v-bind="$attrs"
      :class="[cn('a-drawer__content', props.class), { 'a-drawer-opened': hasEntered }]"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @animationend="onAnimationEnd"
      @animationcancel="onAnimationCancel"
    >
      <div class="a-drawer__handle" aria-hidden="true" />
      <slot />
    </div>
  </Portal>
</template>

<style>
.a-drawer__content {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 50;
  margin-top: 6rem;
  display: flex;
  height: auto;
  flex-direction: column;
  border-top-left-radius: 10px;
  border-top-right-radius: 10px;
  background: hsl(var(--ak-ui-background));
  color: hsl(var(--ak-ui-foreground));
  outline: none;
  box-shadow:
    0 25px 50px -12px rgba(0, 0, 0, 0.3),
    0 12px 24px -8px rgba(0, 0, 0, 0.25);
  touch-action: none;
}
/* Enter animation on open. */
.a-drawer__content[data-state='open'] {
  animation: a-drawer-in 500ms cubic-bezier(0.32, 0.72, 0, 1);
}
/* Silence the enter animation once the initial pass has completed. Same
   specificity + declared later ⇒ cascade-wins. Must be an explicit override,
   not just a `:not(.a-drawer-opened)` gate on the enter rule — in practice
   the browser was still starting a fresh `a-drawer-in` run when the
   `.a-drawer-dragging` class was removed, even though the selector shouldn't
   match (likely because the computed-style recalc raced the class diff). An
   explicit `animation: none` on the "opened + open" state can't be
   misinterpreted. */
.a-drawer__content.a-drawer-opened[data-state='open'] {
  animation: none;
}
.a-drawer__content[data-state='closed'] {
  animation: a-drawer-out 500ms cubic-bezier(0.32, 0.72, 0, 1) forwards;
}
.a-drawer__content.a-drawer-dragging {
  animation: none !important;
  transition: none !important;
}
@keyframes a-drawer-in {
  from {
    transform: translate3d(0, 100%, 0);
  }
  to {
    transform: translate3d(0, 0, 0);
  }
}
/* No explicit `from` — per the CSS Animations spec, the implicit 0% keyframe
   uses the element's computed transform at animation start. So when the user
   releases mid-drag (e.g. `translate3d(0, 300px, 0)`) and we trigger close,
   the animation continues from that dragged position straight into
   `translate3d(0, 100%, 0)`, instead of snapping back to origin first. */
@keyframes a-drawer-out {
  to {
    transform: translate3d(0, 100%, 0);
  }
}
/* Handle visibility: `--ak-ui-muted` is almost identical to `--ak-ui-background`
   in dark mode (both sit in the 240/3-10% band), so the handle disappeared on
   dark surfaces. `--ak-ui-muted-foreground` with ~40% opacity reads cleanly on
   both themes without stealing attention from the content below. */
/* `flex-shrink: 0` pins the handle at full size. Without it, a long list
   inside the drawer's flex column crushes the handle to a sliver because
   flex items default to `flex-shrink: 1` and distribute available space. */
.a-drawer__content > .a-drawer__handle {
  flex-shrink: 0;
  margin: 0.75rem auto 0;
  height: 0.375rem;
  width: 100px;
  border-radius: 999px;
  background: hsl(var(--ak-ui-muted-foreground) / 0.4);
}
@media (prefers-reduced-motion: reduce) {
  .a-drawer__content[data-state='open'],
  .a-drawer__content[data-state='closed'] {
    animation: none;
  }
}
</style>
