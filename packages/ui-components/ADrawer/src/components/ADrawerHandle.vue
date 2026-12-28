<script setup lang="ts">
import { computed } from 'vue';
import { cn } from '@alikhalilll/a-ui-base';
import { useDrawerContext } from '../composables/useDrawerContext';
import type { ADrawerHandleProps } from '../types';

defineOptions({ inheritAttrs: false });
const props = defineProps<ADrawerHandleProps>();
const ctx = useDrawerContext();

const dataState = computed(() => (ctx.isOpen.value ? 'open' : 'closed'));

function onPointerDown(event: PointerEvent) {
  if (ctx.handleOnly.value) ctx.onPress(event);
}
function onPointerMove(event: PointerEvent) {
  if (ctx.handleOnly.value) ctx.onDrag(event);
}
function onPointerUp(event: PointerEvent) {
  if (ctx.handleOnly.value) ctx.onRelease(event);
}
</script>

<template>
  <div
    data-slot="drawer-handle"
    :data-state="dataState"
    aria-hidden="true"
    v-bind="$attrs"
    :class="cn('a-drawer__handle', props.class)"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
  />
  asdadas
</template>

<style>
.a-drawer__handle {
  flex-shrink: 0;
  margin: 0.75rem auto 0;
  height: 0.375rem;
  width: 100px;
  border-radius: 999px;
  background: hsl(var(--ak-ui-muted-foreground) / 0.4);
  touch-action: none;
}
</style>
