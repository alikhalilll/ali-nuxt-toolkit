import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref, nextTick } from 'vue';
import { mount } from './util/mount';
import { useDismissableLayer } from '../src/primitives/useDismissableLayer';

function makeLayer(spies: {
  onPointerDownOutside?: (e: PointerEvent) => void;
  onEscapeKeyDown?: (e: KeyboardEvent) => void;
  onDismiss?: () => void;
}) {
  return defineComponent({
    setup() {
      const el = ref<HTMLElement | null>(null);
      useDismissableLayer({ element: el, enabled: true, ...spies });
      return () => h('div', { ref: el, 'data-layer': true }, 'inside');
    },
  });
}

describe('useDismissableLayer', () => {
  it('fires onPointerDownOutside + onDismiss for a click outside', async () => {
    const onDismiss = vi.fn();
    const Layer = makeLayer({ onDismiss });
    const wrapper = mount(Layer);
    await nextTick();

    const outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('does not fire for a click inside', async () => {
    const onDismiss = vi.fn();
    const Layer = makeLayer({ onDismiss });
    const wrapper = mount(Layer);
    await nextTick();

    const inside = wrapper.element.querySelector('[data-layer]') as HTMLElement;
    inside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));

    expect(onDismiss).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('Escape dismisses only the topmost layer', async () => {
    const outerDismiss = vi.fn();
    const innerDismiss = vi.fn();
    const Outer = makeLayer({ onDismiss: outerDismiss });
    const Inner = makeLayer({ onDismiss: innerDismiss });
    const outerWrapper = mount(Outer);
    await nextTick();
    const innerWrapper = mount(Inner);
    await nextTick();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(innerDismiss).toHaveBeenCalledTimes(1);
    expect(outerDismiss).not.toHaveBeenCalled();

    innerWrapper.unmount();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(outerDismiss).toHaveBeenCalledTimes(1);
    outerWrapper.unmount();
  });

  it('preventDefault on onPointerDownOutside vetoes dismiss', async () => {
    const onDismiss = vi.fn();
    const Layer = makeLayer({
      onDismiss,
      onPointerDownOutside: (e) => e.preventDefault(),
    });
    const wrapper = mount(Layer);
    await nextTick();

    const outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));

    expect(onDismiss).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});
