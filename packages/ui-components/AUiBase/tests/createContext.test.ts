import { describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { mount } from './util/mount';
import { createContext, createOptionalContext } from '../src/primitives/createContext';

describe('createContext', () => {
  it('provides and consumes a typed value within the component tree', () => {
    const [provide, use] = createContext<{ count: number }>('Counter');

    const Child = defineComponent({
      setup() {
        const ctx = use();
        return () => h('span', `count:${ctx.count}`);
      },
    });

    const Root = defineComponent({
      setup() {
        provide({ count: 7 });
        return () => h(Child);
      },
    });

    const wrapper = mount(Root);
    expect(wrapper.element.innerHTML).toContain('count:7');
  });

  it('throws when consumed outside a provider', () => {
    const [, use] = createContext<unknown>('Lonely');
    const Child = defineComponent({
      setup() {
        use();
        return () => null;
      },
    });
    expect(() => mount(Child)).toThrow(/Lonely/);
  });

  it('createOptionalContext returns null outside provider', async () => {
    const [, useOptional] = createOptionalContext<{ v: number }>('Optional');
    let seen: unknown = 'untouched';
    const Child = defineComponent({
      setup() {
        seen = useOptional();
        return () => null;
      },
    });
    mount(Child);
    await nextTick();
    expect(seen).toBeNull();
  });
});
