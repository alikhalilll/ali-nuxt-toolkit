import { createApp, type Component } from 'vue';

export interface MountResult {
  element: HTMLElement;
  unmount: () => void;
}

/**
 * Minimal `mount` shim for primitive tests. The AGhostSkeleton package ships
 * its own test-utils helper; we avoid a shared dep here so a-ui-base stays
 * dependency-light.
 */
export function mount(component: Component, props: Record<string, unknown> = {}): MountResult {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const app = createApp(component, props);
  app.mount(host);
  return {
    element: host,
    unmount() {
      app.unmount();
      host.remove();
    },
  };
}
