import { computed, getCurrentInstance, type ComputedRef } from 'vue';

/**
 * Strip `undefined` entries from a props object so a downstream component's
 * `withDefaults` can take over. Mirrors reka-ui's `useForwardProps` shape so
 * that any wrapper component still uses the familiar v-bind pattern.
 */
export function useForwardProps<T extends object>(props: T): ComputedRef<T> {
  return computed(() => {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(props) as Array<keyof T>) {
      const value = props[key];
      if (value !== undefined) out[key as string] = value;
    }
    return out as T;
  });
}

type EmitsAsProps<Emits> = Emits extends (event: infer E, ...args: infer A) => void
  ? E extends string
    ? { [K in E as `on${Capitalize<K>}`]?: (...args: A) => void }
    : Record<string, unknown>
  : Record<string, unknown>;

function camelToPascal(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Combine `useForwardProps(props)` with an `on<Event>` map derived from the
 * component's own `emits` option. Lets a wrapper `v-bind` a single object to
 * a child that owns both props + listeners.
 */
export function useForwardPropsEmits<T extends object, E extends (...args: never[]) => void>(
  props: T,
  emit: E
): ComputedRef<T & EmitsAsProps<E>> {
  const parsed = useForwardProps(props);
  const instance = getCurrentInstance();
  // Vue stores declared emits in instance.type.emits — either as an array of
  // event names or an object map (the `defineEmits<T>()` generic form compiles
  // to an array at runtime). Both reduce to a list of strings here.
  const emits: string[] = (() => {
    const raw = (instance?.type as { emits?: string[] | Record<string, unknown> } | undefined)
      ?.emits;
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    return Object.keys(raw);
  })();

  const onHandlers = computed(() => {
    const handlers: Record<string, (...args: unknown[]) => void> = {};
    for (const event of emits) {
      const key = `on${camelToPascal(event)}`;
      handlers[key] = (...args: unknown[]) => {
        // Vue's `emit` signature is `(event, ...args)`. The generic `E` is the
        // narrow `defineEmits<…>()` type; the runtime call is identical.
        (emit as unknown as (event: string, ...args: unknown[]) => void)(event, ...args);
      };
    }
    return handlers;
  });

  return computed(() => ({ ...parsed.value, ...onHandlers.value }) as T & EmitsAsProps<E>);
}
