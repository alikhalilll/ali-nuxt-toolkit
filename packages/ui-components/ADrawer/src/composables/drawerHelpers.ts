import type { DrawerDirection } from '../types';

/**
 * Helpers mirrored from vaul-vue's `helpers.ts`:
 *   https://github.com/unovue/vaul-vue/blob/main/packages/vaul-vue/src/helpers.ts
 *
 * - `set` / `reset` manage inline-style overrides + one WeakMap-backed restore
 *   snapshot per element, so drag animations can mutate styles live and we can
 *   put them back on release without clobbering unrelated inline styles.
 * - `getTranslate` reads the current `transform` matrix so we can start the
 *   next drag from wherever an interrupted animation left the element.
 * - `dampenValue` is vaul's rubber-band curve for wrong-direction drag.
 */

type Style = Record<string, string>;

const cache = new WeakMap<HTMLElement, Style>();

export function setStyle(
  el: Element | HTMLElement | null | undefined,
  styles: Style,
  ignoreCache = false
) {
  if (!el || !(el instanceof HTMLElement)) return;
  const previous: Style = {};
  for (const [key, value] of Object.entries(styles)) {
    if (key.startsWith('--')) {
      el.style.setProperty(key, value);
      continue;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    previous[key] = (el.style as any)[key];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (el.style as any)[key] = value;
  }
  if (ignoreCache) return;
  cache.set(el, previous);
}

export function resetStyle(el: Element | HTMLElement | null | undefined, prop?: string) {
  if (!el || !(el instanceof HTMLElement)) return;
  const previous = cache.get(el);
  if (!previous) return;
  if (prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (el.style as any)[prop] = previous[prop];
    return;
  }
  for (const [key, value] of Object.entries(previous)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (el.style as any)[key] = value;
  }
}

export function assignStyle(
  element: HTMLElement | null | undefined,
  style: Partial<CSSStyleDeclaration>
): () => void {
  if (!element) return () => {};
  const prevCss = element.style.cssText;
  Object.assign(element.style, style);
  return () => {
    element.style.cssText = prevCss;
  };
}

export function isVertical(direction: DrawerDirection): boolean {
  return direction === 'top' || direction === 'bottom';
}

export function getTranslate(el: HTMLElement, direction: DrawerDirection): number | null {
  const style = window.getComputedStyle(el);
  const transform =
    style.transform || (style as unknown as { webkitTransform?: string }).webkitTransform || '';
  let match = transform.match(/^matrix3d\((.+)\)$/);
  if (match) {
    return Number.parseFloat(match[1].split(', ')[isVertical(direction) ? 13 : 12]);
  }
  match = transform.match(/^matrix\((.+)\)$/);
  if (match) {
    return Number.parseFloat(match[1].split(', ')[isVertical(direction) ? 5 : 4]);
  }
  return null;
}

export function dampenValue(v: number): number {
  return 8 * (Math.log(v + 1) - 2);
}
