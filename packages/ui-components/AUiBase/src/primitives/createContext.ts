import { inject, provide, type InjectionKey } from 'vue';

/**
 * Typed `provide` / `inject` pair. The required variant throws when consumed
 * outside a provider — use it when a child MUST live inside its root (e.g. a
 * `APopoverContent` without an `APopover` root is a programmer error).
 */
export function createContext<T>(providerName: string) {
  const key: InjectionKey<T> = Symbol(providerName);

  function provideContext(value: T): T {
    provide(key, value);
    return value;
  }

  function useContext(): T {
    const ctx = inject(key);
    if (ctx === undefined) {
      throw new Error(`[${providerName}] context must be used within its provider.`);
    }
    return ctx;
  }

  return [provideContext, useContext, key] as const;
}

/**
 * Nullable variant — returns `null` instead of throwing when no provider is in
 * scope. Use it for optional context lookups (e.g. nested-drawer auto-detect:
 * the inner drawer may or may not have an ancestor drawer).
 */
export function createOptionalContext<T>(providerName: string) {
  const key: InjectionKey<T> = Symbol(providerName);

  function provideContext(value: T): T {
    provide(key, value);
    return value;
  }

  function useContext(): T | null {
    return inject(key, null);
  }

  return [provideContext, useContext, key] as const;
}
