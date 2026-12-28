<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { useId } from '@alikhalilll/a-ui-base';
import { CLOSE_THRESHOLD, SCROLL_LOCK_TIMEOUT } from '../composables/drawerConstants';
import { useDrawer } from '../composables/useDrawer';
import { DRAWER_CONTEXT_KEY, provideDrawerContext } from '../composables/useDrawerContext';
import type { ADrawerProps, ADrawerEmits } from '../types';

/**
 * Drawer root. Owns the open state (controlled via `v-model:open` or
 * uncontrolled via `defaultOpen`), spins up the drag controller (mirrors
 * vaul-vue's `useDrawer` minus snap points), and provides the shared
 * context for Trigger / Overlay / Content / Handle.
 *
 * Nested drawers: when a parent drawer context is already in scope (we
 * inject `DRAWER_CONTEXT_KEY` before providing our own), this drawer
 * reports drag + open-change events upward so the outer drawer scales
 * inversely — matches vaul's `DrawerRootNested` behaviour.
 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<ADrawerProps>(), {
  dismissible: true,
  modal: true,
  shouldScaleBackground: false,
  setBackgroundColorOnScale: true,
  closeThreshold: CLOSE_THRESHOLD,
  scrollLockTimeout: SCROLL_LOCK_TIMEOUT,
  direction: 'bottom',
  noBodyStyles: false,
  handleOnly: false,
});
defineEmits<ADrawerEmits>();

const openModel = defineModel<boolean | undefined>('open', { default: undefined });
const internalOpen = ref<boolean>(!!props.defaultOpen);
const isOpen = computed(() =>
  openModel.value === undefined ? internalOpen.value : !!openModel.value
);
function setOpen(value: boolean) {
  if (openModel.value === undefined) internalOpen.value = value;
  openModel.value = value;
}

const parent = inject(DRAWER_CONTEXT_KEY, null);
const nested = computed(() => props.nested ?? parent !== null);

const drawerRef = ref<HTMLElement | null>(null);
const overlayRef = ref<HTMLElement | null>(null);

const modal = computed(() => props.modal !== false);
const dismissible = computed(() => props.dismissible !== false);
const direction = computed(() => props.direction ?? 'bottom');
const shouldScaleBackground = computed(() => !!props.shouldScaleBackground);
const setBackgroundColorOnScale = computed(() => props.setBackgroundColorOnScale !== false);
const noBodyStyles = computed(() => !!props.noBodyStyles);
const handleOnly = computed(() => !!props.handleOnly);
const closeThreshold = computed(() => props.closeThreshold ?? CLOSE_THRESHOLD);
const scrollLockTimeout = computed(() => props.scrollLockTimeout ?? SCROLL_LOCK_TIMEOUT);

const controller = useDrawer({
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
});

provideDrawerContext({
  isOpen,
  setOpen,
  modal,
  dismissible,
  direction,
  shouldScaleBackground,
  setBackgroundColorOnScale,
  noBodyStyles,
  handleOnly,
  closeThreshold,
  scrollLockTimeout,
  nested,
  drawerRef,
  overlayRef,
  contentId: useId(),
  triggerId: useId(),
  onPress: controller.onPress,
  onDrag: controller.onDrag,
  onRelease: controller.onRelease,
  isDragging: controller.isDragging,
  onNestedOpenChange: controller.onNestedOpenChange,
  onNestedDrag: controller.onNestedDrag,
  onNestedRelease: controller.onNestedRelease,
});
</script>

<template>
  <slot />
</template>
