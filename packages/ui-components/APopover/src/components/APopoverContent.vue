<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import { autoUpdate, flip, offset, shift, size, useFloating } from '@floating-ui/vue';
import type { Middleware, Placement } from '@floating-ui/vue';
import {
  Portal,
  cn,
  usePresence,
  useFocusScope,
  useDismissableLayer,
} from '@alikhalilll/a-ui-base';
import APopoverOverlay from './APopoverOverlay.vue';
import { useAPopoverContext } from '../composables/usePopoverContext';
import type { APopoverContentProps, APopoverContentEmits } from '../types';

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<APopoverContentProps>(), {
  side: 'bottom',
  align: 'center',
  sideOffset: 4,
  alignOffset: 0,
  avoidCollisions: true,
  overlay: false,
  overlayLockScroll: false,
});
const emits = defineEmits<APopoverContentEmits>();

const ctx = useAPopoverContext();
// Two refs intentionally: the outer `positionerRef` owns floating-ui's
// `translate(x, y)` so the inner `contentRef` is free to animate `scale`
// (and anything else transform-based) without clobbering the position.
// Focus-scope, dismissable-layer, presence-tracking all target the inner
// content because that's the surface the user actually interacts with.
const positionerRef = ref<HTMLElement | null>(null);
const contentRef = ref<HTMLElement | null>(null);

/**
 * Keep the content mounted through its exit animation. `data-state="closed"`
 * on the root fires the leave keyframes; `usePresence` watches `animationend`
 * and only unmounts afterwards.
 */
const { isPresent } = usePresence(
  computed(() => ctx.open.value),
  contentRef
);

const placement = computed<Placement>(
  () => (props.align === 'center' ? props.side : `${props.side}-${props.align}`) as Placement
);

const {
  floatingStyles,
  placement: resolvedPlacement,
  isPositioned,
} = useFloating(ctx.triggerRef, positionerRef, {
  // Pass `open` so `@floating-ui/vue` resets `isPositioned` to `false` on
  // close. Without this, `isPositioned` latches `true` after the first open
  // and the first-frame flash guard (`[data-positioned]`) is bypassed on
  // every subsequent open.
  open: () => ctx.open.value,
  strategy: 'fixed',
  placement,
  whileElementsMounted: autoUpdate,
  middleware: computed<Middleware[]>(() => {
    const list: Middleware[] = [
      offset({ mainAxis: props.sideOffset, alignmentAxis: props.alignOffset }),
    ];
    if (props.avoidCollisions) {
      list.push(flip({ mainAxis: true, crossAxis: false, fallbackAxisSideDirection: 'none' }));
      list.push(shift({ padding: 8 }));
    }
    list.push(
      size({
        padding: 8,
        apply({ elements, availableWidth, availableHeight, rects }) {
          // The CSS var name we expose downstream (`ACountrySelect`'s picker
          // caps its list height off this). `--a-popover-content-available-*`
          // is the public contract; reka's legacy `--reka-popover-content-*`
          // is handled by Step 5's consumer rename.
          const style = (elements.floating as HTMLElement).style;
          style.setProperty('--a-popover-content-available-width', `${availableWidth}px`);
          style.setProperty('--a-popover-content-available-height', `${availableHeight}px`);
          style.setProperty('--a-popover-anchor-width', `${rects.reference.width}px`);
          style.setProperty('--a-popover-anchor-height', `${rects.reference.height}px`);
        },
      })
    );
    return list;
  }),
});

watchEffect(() => {
  if (isPositioned.value) emits('placed');
});

const dataState = computed(() => (ctx.open.value ? 'open' : 'closed'));
const dataSide = computed(() => resolvedPlacement.value.split('-')[0]);
const dataAlign = computed(() => resolvedPlacement.value.split('-')[1] ?? 'center');

// Focus-trap when modal. The focus-scope stack means a nested popover opened
// inside a modal dialog pauses the dialog's trap — same pattern as reka.
useFocusScope({
  element: contentRef,
  trapped: computed(() => ctx.modal.value && ctx.open.value),
  loop: true,
  onUnmountAutoFocus: (event) => {
    // Return focus to the trigger on close (reka-compatible default).
    if (event.defaultPrevented) return;
    const trigger = ctx.triggerRef.value;
    if (trigger) {
      event.preventDefault();
      trigger.focus({ preventScroll: true });
    }
  },
});

useDismissableLayer({
  element: contentRef,
  enabled: computed(() => ctx.open.value),
  onDismiss: () => ctx.setOpen(false),
  onPointerDownOutside: (event) => {
    // Ignore pointerdowns on the trigger — the trigger's own @click toggles
    // the state and we'd otherwise double-toggle (close here, re-open on click).
    const trigger = ctx.triggerRef.value;
    if (trigger && trigger.contains(event.target as Node)) event.preventDefault();
  },
});
</script>

<template>
  <Portal>
    <APopoverOverlay
      v-if="isPresent && props.overlay"
      :class="props.overlayClass"
      :lock-scroll="props.overlayLockScroll"
      :data-state="dataState"
    />
    <div
      v-if="isPresent"
      :ref="(el: unknown) => (positionerRef = (el as HTMLElement | null) ?? null)"
      :data-positioned="isPositioned ? '' : undefined"
      :style="[floatingStyles, !isPositioned ? { opacity: '0', pointerEvents: 'none' } : {}]"
      class="a-popover__positioner"
    >
      <div
        :id="ctx.contentId"
        :ref="(el: unknown) => (contentRef = (el as HTMLElement | null) ?? null)"
        role="dialog"
        :aria-modal="ctx.modal.value ? 'true' : undefined"
        :data-state="dataState"
        :data-side="dataSide"
        :data-align="dataAlign"
        data-slot="popover-content"
        tabindex="-1"
        v-bind="$attrs"
        :class="cn('a-popover__content', props.class)"
      >
        <slot />
      </div>
    </div>
  </Portal>
</template>

<!--
  Teleported to <body> by Portal. `<style scoped>` data-attributes don't propagate
  through teleport, so the dropdown surface is styled unscoped. Class names are
  uniquely prefixed `a-popover__*`.
-->
<style>
/* Outer positioner owns floating-ui's `transform: translate(x, y)`. It never
   animates — keeps the content pinned to the trigger. Flash guard also lives
   here: before floating-ui's first measure, the positioner sits at viewport
   (0, 0); opacity + pointer-events block it until `[data-positioned]` lands. */
.a-popover__positioner {
  z-index: 60;
}
.a-popover__positioner:not([data-positioned]) {
  opacity: 0 !important;
  pointer-events: none !important;
}

/* Inner content owns the entrance/exit animation. `transform-origin` is
   derived from `data-side` / `data-align` so the scale pivots from the edge
   closest to the trigger — gives the impression of the panel "growing out"
   of the trigger rather than appearing in mid-air. */
.a-popover__content {
  width: 18rem;
  padding: 1rem;
  border-radius: calc(var(--ak-ui-radius) - 2px);
  border: 1px solid hsl(var(--ak-ui-border) / 0.7);
  background: hsl(var(--ak-ui-popover));
  color: hsl(var(--ak-ui-popover-foreground));
  outline: none;
  box-shadow:
    0 20px 25px -5px rgba(0, 0, 0, 0.15),
    0 8px 10px -6px rgba(0, 0, 0, 0.15);
  will-change: transform, opacity;
}

/* Side-aware transform-origin: pivot grows from the trigger edge. */
.a-popover__content[data-side='top'] {
  transform-origin: center bottom;
}
.a-popover__content[data-side='bottom'] {
  transform-origin: center top;
}
.a-popover__content[data-side='left'] {
  transform-origin: right center;
}
.a-popover__content[data-side='right'] {
  transform-origin: left center;
}
.a-popover__content[data-side='top'][data-align='start'] {
  transform-origin: left bottom;
}
.a-popover__content[data-side='top'][data-align='end'] {
  transform-origin: right bottom;
}
.a-popover__content[data-side='bottom'][data-align='start'] {
  transform-origin: left top;
}
.a-popover__content[data-side='bottom'][data-align='end'] {
  transform-origin: right top;
}
.a-popover__content[data-side='left'][data-align='start'] {
  transform-origin: right top;
}
.a-popover__content[data-side='left'][data-align='end'] {
  transform-origin: right bottom;
}
.a-popover__content[data-side='right'][data-align='start'] {
  transform-origin: left top;
}
.a-popover__content[data-side='right'][data-align='end'] {
  transform-origin: left bottom;
}

.a-popover__content[data-state='open'] {
  animation: a-popover-in 180ms cubic-bezier(0.16, 1, 0.3, 1);
}
.a-popover__content[data-state='closed'] {
  animation: a-popover-out 130ms cubic-bezier(0.3, 0, 0.7, 1) forwards;
}

@keyframes a-popover-in {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes a-popover-out {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(0.96);
  }
}
@media (prefers-reduced-motion: reduce) {
  .a-popover__content[data-state='open'],
  .a-popover__content[data-state='closed'] {
    animation: none;
  }
}
</style>
