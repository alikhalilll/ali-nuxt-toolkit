<script setup lang="ts">
import { computed, ref } from 'vue';
import { useId } from '@alikhalilll/a-ui-base';
import { provideAPopoverContext } from '../composables/usePopoverContext';
import type { APopoverProps, APopoverEmits } from '../types';

/**
 * Root for the popover tree. Owns the open state (controlled via
 * `v-model:open` or uncontrolled via `defaultOpen`), the shared trigger /
 * content ids, and the trigger element ref that `APopoverContent` positions
 * against via floating-ui.
 *
 * Defaults `modal=true` so the popover traps focus, dismisses on outside
 * clicks / Escape, and pairs naturally with `APopoverContent :overlay`.
 * Pass `:modal="false"` for tooltip-style non-modal popovers.
 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<APopoverProps>(), { modal: true });
const emits = defineEmits<APopoverEmits>();

const open = defineModel<boolean | undefined>('open', { default: undefined });

const internalOpen = ref<boolean>(!!props.defaultOpen);
const isOpen = computed(() => (open.value === undefined ? internalOpen.value : !!open.value));

function setOpen(value: boolean) {
  if (open.value === undefined) internalOpen.value = value;
  open.value = value;
  emits('update:open', value);
}

provideAPopoverContext({
  open: isOpen,
  setOpen,
  toggle: () => setOpen(!isOpen.value),
  modal: computed(() => props.modal ?? true),
  triggerId: useId(),
  contentId: useId(),
  triggerRef: ref<HTMLElement | null>(null),
});
</script>

<template>
  <slot />
</template>
