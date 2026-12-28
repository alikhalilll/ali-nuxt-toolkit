<script setup lang="ts">
import { computed } from 'vue';
import { cn, usePresence } from '@alikhalilll/a-ui-base';
import { useDrawerContext } from '../composables/useDrawerContext';
import type { ADrawerOverlayProps } from '../types';

defineOptions({ inheritAttrs: false });
const props = defineProps<ADrawerOverlayProps>();
const ctx = useDrawerContext();

// Mount through the exit animation so the fade-out keyframes run — matches
// reka Dialog's Presence wrapping that vaul inherited.
const { isPresent } = usePresence(
  computed(() => ctx.isOpen.value),
  ctx.overlayRef
);
const dataState = computed(() => (ctx.isOpen.value ? 'open' : 'closed'));
</script>

<template>
  <div
    v-if="isPresent"
    :ref="(el: unknown) => (ctx.overlayRef.value = el as HTMLElement | null)"
    data-slot="drawer-overlay"
    :data-state="dataState"
    aria-hidden="true"
    v-bind="$attrs"
    :class="cn('a-drawer__overlay', props.class)"
  />
</template>

<style>
.a-drawer__overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.7);
}
.a-drawer__overlay[data-state='open'] {
  animation: a-drawer-overlay-in 200ms ease-out;
}
.a-drawer__overlay[data-state='closed'] {
  animation: a-drawer-overlay-out 150ms ease-in forwards;
}
@keyframes a-drawer-overlay-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
/* No explicit `from` — implicit 0% keyframe uses the element's computed
   opacity at animation start. Lets the fade-out continue from whatever
   opacity the drag set inline, instead of snapping back to 1 first. */
@keyframes a-drawer-overlay-out {
  to {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .a-drawer__overlay[data-state='open'],
  .a-drawer__overlay[data-state='closed'] {
    animation: none;
  }
}
</style>
