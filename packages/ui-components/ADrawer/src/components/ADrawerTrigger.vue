<script setup lang="ts">
import { computed } from 'vue';
import { Primitive } from '@alikhalilll/a-ui-base';
import { useDrawerContext } from '../composables/useDrawerContext';
import type { ADrawerTriggerProps } from '../types';

const props = withDefaults(defineProps<ADrawerTriggerProps>(), { asChild: false });
const ctx = useDrawerContext();

const ariaExpanded = computed(() => (ctx.isOpen.value ? 'true' : 'false'));
const dataState = computed(() => (ctx.isOpen.value ? 'open' : 'closed'));

function onClick(event: MouseEvent) {
  if (event.defaultPrevented) return;
  ctx.setOpen(!ctx.isOpen.value);
}
</script>

<template>
  <Primitive
    :id="ctx.triggerId"
    :as="asChild ? undefined : 'button'"
    :as-child="asChild"
    :type="asChild ? undefined : 'button'"
    :data-state="dataState"
    :aria-haspopup="'dialog'"
    :aria-expanded="ariaExpanded"
    :aria-controls="ctx.contentId"
    data-slot="drawer-trigger"
    @click="onClick"
  >
    <slot />
  </Primitive>
</template>
