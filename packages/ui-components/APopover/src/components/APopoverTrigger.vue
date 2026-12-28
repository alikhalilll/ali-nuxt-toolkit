<script setup lang="ts">
import { computed } from 'vue';
import { Primitive } from '@alikhalilll/a-ui-base';
import { useAPopoverContext } from '../composables/usePopoverContext';
import type { APopoverTriggerProps } from '../types';

const props = withDefaults(defineProps<APopoverTriggerProps>(), { asChild: false });
const ctx = useAPopoverContext();

const ariaExpanded = computed(() => (ctx.open.value ? 'true' : 'false'));
const dataState = computed(() => (ctx.open.value ? 'open' : 'closed'));

function onClick(event: MouseEvent) {
  // Let a parent explicit click handler run (via native events on the slot child
  // when `asChild`) before we toggle — matches reka's trigger behavior.
  if (event.defaultPrevented) return;
  ctx.toggle();
}

function captureRef(el: unknown) {
  // `<Primitive>` is a Vue component, so a template `:ref` on it resolves to
  // the component proxy. Unwrap to the rendered DOM element — floating-ui and
  // `trigger.focus()` / `trigger.contains()` all need the real node.
  const dom = (el as { $el?: unknown } | null)?.$el ?? el;
  ctx.triggerRef.value = dom instanceof HTMLElement ? dom : null;
}
</script>

<template>
  <Primitive
    :id="ctx.triggerId"
    :ref="captureRef"
    :as="asChild ? undefined : 'button'"
    :as-child="asChild"
    :type="asChild ? undefined : 'button'"
    :data-state="dataState"
    :aria-haspopup="'dialog'"
    :aria-expanded="ariaExpanded"
    :aria-controls="ctx.contentId"
    data-slot="popover-trigger"
    @click="onClick"
  >
    <slot />
  </Primitive>
</template>
