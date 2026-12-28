import { Teleport, defineComponent, h, type PropType } from 'vue';

/**
 * Teleport wrapper that no-ops during SSR so popovers / drawers don't produce
 * mismatched HTML on hydrate. When `disabled`, renders inline (matches reka's
 * `*Portal` semantics so the consumer can toggle it mid-tree).
 */
// Single-word name is deliberate — matches the radix/reka convention these
// primitives are modelled on. The `Portal` identifier is stable API.
export const Portal = defineComponent({
  // eslint-disable-next-line vue/multi-word-component-names
  name: 'Portal',
  props: {
    to: { type: [String, Object] as PropType<string | HTMLElement>, default: 'body' },
    disabled: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    return () => {
      const children = slots.default?.();
      if (typeof document === 'undefined') return children;
      return h(
        Teleport as unknown as new () => unknown,
        { to: props.to as never, disabled: props.disabled },
        children as never
      );
    };
  },
});
