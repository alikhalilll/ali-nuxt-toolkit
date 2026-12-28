import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from './util/mount';
import { Primitive } from '../src/primitives/Primitive';

describe('Primitive', () => {
  it('renders as a div by default', () => {
    const Root = defineComponent({
      setup() {
        return () => h(Primitive, { class: 'foo' }, { default: () => 'hello' });
      },
    });
    const wrapper = mount(Root);
    const child = wrapper.element.firstElementChild!;
    expect(child.tagName).toBe('DIV');
    expect(child.classList.contains('foo')).toBe(true);
    expect(child.textContent).toBe('hello');
  });

  it('renders as a custom tag', () => {
    const Root = defineComponent({
      setup() {
        return () => h(Primitive, { as: 'button', type: 'button' }, { default: () => 'click' });
      },
    });
    const wrapper = mount(Root);
    const child = wrapper.element.firstElementChild!;
    expect(child.tagName).toBe('BUTTON');
    expect(child.getAttribute('type')).toBe('button');
  });

  it('asChild merges attrs onto the slot child', () => {
    const Root = defineComponent({
      setup() {
        return () =>
          h(
            Primitive,
            { asChild: true, 'data-test': 'wired' },
            { default: () => h('button', { class: 'own' }, 'label') }
          );
      },
    });
    const wrapper = mount(Root);
    const btn = wrapper.element.firstElementChild!;
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.classList.contains('own')).toBe(true);
    expect(btn.getAttribute('data-test')).toBe('wired');
  });

  it('asChild child wins on prop conflicts', () => {
    const Root = defineComponent({
      setup() {
        return () =>
          h(
            Primitive,
            { asChild: true, type: 'button' },
            { default: () => h('button', { type: 'submit' }) }
          );
      },
    });
    const wrapper = mount(Root);
    const btn = wrapper.element.firstElementChild!;
    expect(btn.getAttribute('type')).toBe('submit');
  });
});
