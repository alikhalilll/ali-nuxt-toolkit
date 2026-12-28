import { describe, expect, it } from 'vitest';
import { defineComponent, h, ref, nextTick, type ComputedRef } from 'vue';
import { mount } from './util/mount';
import { usePresence } from '../src/primitives/usePresence';

describe('usePresence', () => {
  it('is present immediately when mounted open', async () => {
    let seen: ComputedRef<boolean> | null = null;
    const Comp = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null);
        const present = ref(true);
        const r = usePresence(present, el);
        seen = r.isPresent;
        return () => h('div', { ref: el });
      },
    });
    mount(Comp);
    await nextTick();
    expect(seen!.value).toBe(true);
  });

  it('unmounts immediately when no exit animation is defined', async () => {
    let probe: { isPresent: ComputedRef<boolean>; present: { value: boolean } } | null = null;
    const Comp = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null);
        const present = ref(true);
        const r = usePresence(present, el);
        probe = { isPresent: r.isPresent, present };
        return () => h('div', { ref: el });
      },
    });
    mount(Comp);
    await nextTick();
    probe!.present.value = false;
    // Watcher awaits one nextTick before dispatching; wait two to be safe.
    await nextTick();
    await nextTick();
    expect(probe!.isPresent.value).toBe(false);
  });
});
