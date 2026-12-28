import type { ComputedRef, Ref } from 'vue';
import { createContext } from '@alikhalilll/a-ui-base';

export interface APopoverContext {
  open: ComputedRef<boolean>;
  setOpen: (value: boolean) => void;
  toggle: () => void;
  modal: ComputedRef<boolean>;
  triggerId: string;
  contentId: string;
  triggerRef: Ref<HTMLElement | null>;
}

export const [provideAPopoverContext, useAPopoverContext] =
  createContext<APopoverContext>('APopover');
