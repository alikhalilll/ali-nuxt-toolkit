import { describe, expect, it } from 'vitest';
import { defineComponent, h, ref, nextTick } from 'vue';
import { mount } from './util/mount';
import { useFocusScope, getTabbableCandidates } from '../src/primitives/useFocusScope';

describe('getTabbableCandidates', () => {
  it('collects focusable elements in tab order and skips disabled', () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <button tabindex="0">a</button>
      <input tabindex="0" />
      <button tabindex="0" disabled>skip</button>
      <a href="#" tabindex="0">link</a>
    `;
    document.body.appendChild(host);
    const candidates = getTabbableCandidates(host);
    expect(candidates.map((c) => c.tagName.toLowerCase())).toEqual(['button', 'input', 'a']);
    host.remove();
  });
});

async function flushMicrotasks() {
  // Our focus scope defers mount autofocus by a nextTick + flush: 'post'.
  await nextTick();
  await new Promise((r) => setTimeout(r, 0));
}

describe('useFocusScope', () => {
  it('autofocuses the first tabbable element on mount', async () => {
    const Scope = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null);
        useFocusScope({ element: el, trapped: true });
        return () =>
          h('div', { ref: el, tabindex: '-1' }, [
            h('button', { tabindex: '0', 'data-first': true }, 'first'),
            h('button', { tabindex: '0' }, 'second'),
          ]);
      },
    });
    mount(Scope);
    await flushMicrotasks();
    const first = document.querySelector('[data-first]') as HTMLButtonElement;
    expect(document.activeElement).toBe(first);
  });

  it('traps Tab at the last candidate when loop=false', async () => {
    const Scope = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null);
        useFocusScope({ element: el, trapped: true });
        return () =>
          h('div', { ref: el, tabindex: '-1' }, [
            h('button', { tabindex: '0', 'data-first': true }, 'first'),
            h('button', { tabindex: '0', 'data-last': true }, 'last'),
          ]);
      },
    });
    mount(Scope);
    await flushMicrotasks();
    const last = document.querySelector('[data-last]') as HTMLButtonElement;
    last.focus();
    const container = last.parentElement!;
    const tab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    container.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
  });

  it('loop=true wraps Tab from last back to first', async () => {
    const Scope = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null);
        useFocusScope({ element: el, trapped: true, loop: true });
        return () =>
          h('div', { ref: el, tabindex: '-1' }, [
            h('button', { tabindex: '0', 'data-first': true }, 'first'),
            h('button', { tabindex: '0', 'data-last': true }, 'last'),
          ]);
      },
    });
    mount(Scope);
    await flushMicrotasks();
    const first = document.querySelector('[data-first]') as HTMLButtonElement;
    const last = document.querySelector('[data-last]') as HTMLButtonElement;
    last.focus();
    const tab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    last.parentElement!.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);
  });
});
