import {
  nextTick,
  onBeforeUnmount,
  reactive,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';

interface FocusScopeAPI {
  paused: boolean;
  pause(): void;
  resume(): void;
}

/**
 * Global stack of active focus scopes. The top-of-stack is the only one that
 * traps focus — ancestors are paused so Tab inside a nested popover doesn't
 * get yanked back into the outer dialog's trap.
 */
const scopeStack: FocusScopeAPI[] = [];

function addScope(scope: FocusScopeAPI) {
  const active = scopeStack[scopeStack.length - 1];
  if (active && active !== scope) active.pause();
  const existing = scopeStack.indexOf(scope);
  if (existing !== -1) scopeStack.splice(existing, 1);
  scopeStack.push(scope);
  scope.resume();
}

function removeScope(scope: FocusScopeAPI) {
  const idx = scopeStack.indexOf(scope);
  if (idx !== -1) scopeStack.splice(idx, 1);
  scopeStack[scopeStack.length - 1]?.resume();
}

function isDisabled(node: HTMLElement): boolean {
  return (
    (node as HTMLButtonElement).disabled === true ||
    (typeof node.matches === 'function' && node.matches(':disabled'))
  );
}

function isHidden(node: HTMLElement, upTo: HTMLElement | null): boolean {
  if (getComputedStyle(node).visibility === 'hidden') return true;
  let current: HTMLElement | null = node;
  while (current) {
    if (upTo && current === upTo) return false;
    if (getComputedStyle(current).display === 'none') return true;
    current = current.parentElement;
  }
  return false;
}

export function getTabbableCandidates(container: HTMLElement): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (raw) => {
      const node = raw as HTMLElement;
      if (node.hasAttribute('inert')) return NodeFilter.FILTER_REJECT;
      const isHiddenInput =
        node.tagName === 'INPUT' && (node as HTMLInputElement).type === 'hidden';
      if (isDisabled(node) || (node as HTMLElement).hidden || isHiddenInput) {
        return NodeFilter.FILTER_SKIP;
      }
      return node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  while (walker.nextNode()) nodes.push(walker.currentNode as HTMLElement);
  return nodes.sort((a, b) => {
    if (a.tabIndex === b.tabIndex) return 0;
    if (a.tabIndex === 0) return 1;
    if (b.tabIndex === 0) return -1;
    return a.tabIndex - b.tabIndex;
  });
}

function findVisible(elements: HTMLElement[], container: HTMLElement): HTMLElement | null {
  for (const el of elements) if (!isHidden(el, container)) return el;
  return null;
}

function getTabbableEdges(container: HTMLElement): [HTMLElement | null, HTMLElement | null] {
  const candidates = getTabbableCandidates(container);
  return [findVisible(candidates, container), findVisible([...candidates].reverse(), container)];
}

function focusElement(el: HTMLElement | null, { select = false } = {}) {
  if (!el || typeof el.focus !== 'function') return;
  const prev = (el.ownerDocument.activeElement as HTMLElement | null) ?? null;
  el.focus({ preventScroll: true });
  if (el !== prev && select && el instanceof HTMLInputElement && typeof el.select === 'function') {
    el.select();
  }
}

export interface FocusScopeOptions {
  element: Ref<HTMLElement | null>;
  /** When true, Tab cycles inside; focus leaving via other means is pulled back. */
  trapped: MaybeRefOrGetter<boolean>;
  /** When true, Tab at the last candidate wraps to the first (and Shift+Tab inversely). */
  loop?: MaybeRefOrGetter<boolean>;
  /** Fired before default autofocus. Call `preventDefault()` to skip autofocus on mount. */
  onMountAutoFocus?: (event: Event) => void;
  /** Fired before focus returns to the previous element on unmount. `preventDefault()` to skip. */
  onUnmountAutoFocus?: (event: Event) => void;
}

/**
 * Focus trap + stack-aware pause/resume. Supports nested scopes: innermost is
 * active, outer is paused until the inner unmounts. Deliberately scoped to
 * light-DOM + same-origin — we don't render into shadow roots or cross iframes.
 */
export function useFocusScope(options: FocusScopeOptions): void {
  const { element, trapped, loop, onMountAutoFocus, onUnmountAutoFocus } = options;
  let lastFocused: HTMLElement | null = null;

  const scope: FocusScopeAPI = reactive({
    paused: false as boolean,
    pause() {
      this.paused = true;
    },
    resume() {
      this.paused = false;
    },
  });

  function handleKeyDown(event: KeyboardEvent) {
    if (!toValue(trapped)) return;
    if (scope.paused) return;
    if (event.defaultPrevented) return;
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const container = element.value;
    if (!container) return;
    const [first, last] = getTabbableEdges(container);
    if (!first || !last) {
      if (event.target === container) event.preventDefault();
      return;
    }
    const active = container.ownerDocument.activeElement as HTMLElement | null;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      if (toValue(loop)) focusElement(last, { select: true });
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      if (toValue(loop)) focusElement(first, { select: true });
    }
  }

  function handleFocusIn(event: FocusEvent) {
    if (scope.paused) return;
    if (!toValue(trapped)) return;
    const container = element.value;
    if (!container) return;
    const target = event.target as HTMLElement | null;
    if (target && container.contains(target)) {
      lastFocused = target;
    } else {
      focusElement(lastFocused, { select: true });
    }
  }

  function handleFocusOut(event: FocusEvent) {
    if (scope.paused) return;
    if (!toValue(trapped)) return;
    const container = element.value;
    if (!container) return;
    const related = event.relatedTarget as HTMLElement | null;
    // Null relatedTarget → tab switch or element removal; let the browser handle.
    if (related === null) return;
    if (!container.contains(related)) focusElement(lastFocused, { select: true });
  }

  const stopElementWatch = watch(
    () => element.value,
    async (node, _prev, onCleanup) => {
      if (!node) return;

      // Autofocus on mount — wait a tick so content is rendered + measurable.
      await nextTick();
      if (element.value !== node) return;

      const prevActive = (node.ownerDocument.activeElement as HTMLElement | null) ?? null;
      const mountEvent = new CustomEvent('focusScope.mountAutoFocus', {
        bubbles: false,
        cancelable: true,
      });
      onMountAutoFocus?.(mountEvent);
      if (!mountEvent.defaultPrevented && !node.contains(prevActive)) {
        const [first] = getTabbableEdges(node);
        if (first) focusElement(first, { select: true });
        else focusElement(node);
      }

      addScope(scope);

      const doc = node.ownerDocument;
      node.addEventListener('keydown', handleKeyDown);
      doc.addEventListener('focusin', handleFocusIn);
      doc.addEventListener('focusout', handleFocusOut);

      onCleanup(() => {
        node.removeEventListener('keydown', handleKeyDown);
        doc.removeEventListener('focusin', handleFocusIn);
        doc.removeEventListener('focusout', handleFocusOut);

        const unmountEvent = new CustomEvent('focusScope.unmountAutoFocus', {
          bubbles: false,
          cancelable: true,
        });
        onUnmountAutoFocus?.(unmountEvent);
        // Defer the restore by a microtask so any layer opened by the same
        // click (e.g. clicking a trigger that closes us + opens another) gets
        // to claim focus first.
        setTimeout(() => {
          if (!unmountEvent.defaultPrevented && prevActive?.isConnected) {
            focusElement(prevActive, { select: true });
          }
          removeScope(scope);
        }, 0);
      });
    },
    { immediate: true, flush: 'post' }
  );

  onBeforeUnmount(() => {
    stopElementWatch();
  });
}
