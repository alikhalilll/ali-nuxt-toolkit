<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { APopover } from '@alikhalilll/a-popover';
import { ADrawer, DRAWER_CONTEXT_KEY } from '@alikhalilll/a-drawer';
import { provideResponsivePopoverContext } from '../composables/useResponsivePopoverContext';
import type { AResponsivePopoverProps, AResponsivePopoverSlots } from '../types';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<AResponsivePopoverProps>(), {
  breakpoint: '(min-width: 768px)',
  modal: true,
  scrollLock: 'events',
  forceBottomSheet: false,
});

/**
 * Nesting auto-detect: if an outer `ADrawer` is in scope, `inject` picks up
 * its context — `ADrawer`'s root provides under `DRAWER_CONTEXT_KEY` and
 * also injects it to self-detect nesting. Vue's provide/inject follows the
 * component tree the same way the previous `$parent` walk did (the inner
 * popover inherits the outer drawer's slot-content owner chain), so an
 * inner popover rendered inside an outer drawer's default slot still sees
 * the parent drawer here.
 *
 * Slot-content caveat: when the responsive popover sits inside another
 * component's default slot (e.g. `<AModal><ATelInput/></AModal>`), neither
 * inject nor the old walk crosses the slot boundary — Vue's provide/inject
 * goes through the slot-content owner, not through the component that
 * renders `<slot/>`. Pass the `nested` prop explicitly from the consumer in
 * that case.
 */
const parentDrawer = inject(DRAWER_CONTEXT_KEY, null);
const autoDetectedNested = parentDrawer !== null;
const nested = computed(() => props.nested ?? autoDetectedNested);

defineSlots<AResponsivePopoverSlots>();

const open = defineModel<boolean>('open');

// Render-mode resolution. Today only `forceBottomSheet` short-circuits ahead of
// the media-query default; a future `forcePopover` would slot in as another
// branch before the fallback (dispatch-style — new render variants land as new
// entries, not as new conditions tangled into the consumer).
const isDesktopByMedia = useMediaQuery(() => props.breakpoint);
// SSR has no window.matchMedia, so `useMediaQuery` returns `false` on the
// server and the v-if below would flip to the mobile Drawer branch. The
// client then re-evaluates on mount and renders the desktop Popover branch —
// which produces a hydration branch swap (comment vs fragment), drifts every
// downstream `useId()` counter by one, and leaves the SSR'd drawer marker
// next to the freshly mounted popover trigger — a visible duplicate control.
// Pin to the desktop branch during SSR and the first client render; the real
// media query takes over on mount.
const isMounted = ref(false);
onMounted(() => {
  isMounted.value = true;
});
const isDesktop = computed(() => {
  if (props.forceBottomSheet) return false;
  if (!isMounted.value) return true;
  return isDesktopByMedia.value;
});

// Default to `modal=true` on both branches so the picker's focus scope stacks on
// top of an outer dialog's scope — otherwise an outer trap yanks focus away from
// this picker's search input. Explicit `props.modal === false` opts out
// (tooltip-style popover, drawer with no overlay).
const desktopModal = computed(() => props.modal !== false);
const drawerModal = computed(() => props.modal !== false);

// Always skip the drawer's body-style mutations — `useEventScrollLock` in
// `AResponsivePopoverContent` owns scroll prevention, and that approach is
// sticky-safe where `body { overflow: hidden; position: fixed }` isn't.
const drawerNoBodyStyles = computed(() => true);

provideResponsivePopoverContext({
  open: computed(() => open.value ?? false),
  isDesktop: computed(() => isDesktop.value),
  scrollLock: computed(() => props.scrollLock),
});
</script>

<template>
  <APopover
    v-if="isDesktop"
    v-model:open="open"
    :modal="desktopModal"
    data-slot="responsive-popover"
  >
    <slot :is-desktop="true" />
  </APopover>
  <ADrawer
    v-else
    v-model:open="open"
    :modal="drawerModal"
    :no-body-styles="drawerNoBodyStyles"
    :nested="nested"
    data-slot="responsive-popover"
  >
    <slot :is-desktop="false" />
  </ADrawer>
</template>
