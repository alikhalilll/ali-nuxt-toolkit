export { default as ADrawer } from './components/ADrawer.vue';
export { default as ADrawerTrigger } from './components/ADrawerTrigger.vue';
export { default as ADrawerContent } from './components/ADrawerContent.vue';
export { default as ADrawerOverlay } from './components/ADrawerOverlay.vue';
export { default as ADrawerHandle } from './components/ADrawerHandle.vue';

export { DRAWER_CONTEXT_KEY, useDrawerContext } from './composables/useDrawerContext';
export type { DrawerContext } from './composables/useDrawerContext';

export type {
  ADrawerProps,
  ADrawerEmits,
  ADrawerTriggerProps,
  ADrawerContentProps,
  ADrawerContentEmits,
  ADrawerOverlayProps,
  ADrawerHandleProps,
  DrawerDirection,
} from './types';
