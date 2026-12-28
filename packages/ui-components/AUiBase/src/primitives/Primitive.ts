import {
  Comment,
  Text,
  Fragment,
  cloneVNode,
  defineComponent,
  h,
  mergeProps,
  type Component,
  type PropType,
  type Slots,
  type VNode,
  type VNodeArrayChildren,
} from 'vue';

export type AsTag = 'a' | 'button' | 'div' | 'span' | 'label' | 'ul' | 'li' | 'nav' | (string & {});

export interface PrimitiveProps {
  /** When true, merge props onto the single slot child instead of rendering a wrapper. */
  asChild?: boolean;
  /** The tag or component to render when not `asChild`. Default `"div"`. */
  as?: AsTag | Component;
}

const SELF_CLOSING = new Set(['area', 'img', 'input']);

function flattenFragments(children: VNodeArrayChildren): VNode[] {
  const out: VNode[] = [];
  for (const child of children) {
    if (child == null || typeof child === 'boolean') continue;
    if (Array.isArray(child)) {
      out.push(...flattenFragments(child));
      continue;
    }
    const vnode = child as VNode;
    if (vnode.type === Fragment) {
      out.push(...flattenFragments((vnode.children as VNodeArrayChildren) ?? []));
    } else {
      out.push(vnode);
    }
  }
  return out;
}

/**
 * Render the single non-comment child of the default slot with `attrs` merged in.
 * Matches reka-ui's Slot semantics — the child's own props win over inherited
 * attrs so an explicit `<MyBtn :disabled="true">` beats a forwarded `disabled`.
 */
export function renderSlotChild(
  attrs: Record<string, unknown>,
  slots: Slots
): VNode | VNode[] | null {
  if (!slots.default) return null;
  const children = flattenFragments(slots.default());
  const firstRealIndex = children.findIndex(
    (child) => child.type !== Comment && child.type !== Text
  );
  if (firstRealIndex === -1) return children;
  const first = children[firstRealIndex];
  const merged = first.props ? mergeProps(attrs, first.props) : attrs;
  // Drop `ref` from the merged props — the child's own ref already carries
  // its owner, and cloneVNode would otherwise double-register.
  if (merged !== attrs) delete merged.ref;
  const cloned = cloneVNode({ ...first, props: {} }, merged);
  if (children.length === 1) return cloned;
  const out = [...children];
  out[firstRealIndex] = cloned;
  return out;
}

/**
 * Low-level component that renders either a wrapper element (`as`) or merges
 * its attrs onto the single slot child (`asChild`). Our popover / drawer
 * triggers use `asChild` so consumers can keep their own `<button>` while
 * still receiving the a11y + event wiring.
 */
// Single-word name is deliberate — matches the radix/reka convention these
// primitives are modelled on. The `Primitive` identifier is stable API.
export const Primitive = defineComponent({
  // eslint-disable-next-line vue/multi-word-component-names
  name: 'Primitive',
  inheritAttrs: false,
  props: {
    asChild: { type: Boolean, default: false },
    as: {
      type: [String, Object, Function] as PropType<AsTag | Component>,
      default: 'div',
    },
  },
  setup(props, { attrs, slots }) {
    return () => {
      const as = props.as;
      if (props.asChild || as === 'template') {
        return renderSlotChild(attrs, slots);
      }
      if (typeof as === 'string' && SELF_CLOSING.has(as)) {
        return h(as, attrs);
      }
      return h(as as never, attrs, { default: slots.default });
    };
  },
});
