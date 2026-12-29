---
'@alikhalilll/a-drawer': patch
---

Fix the drawer enter animation being suppressed on the second-and-later open.

The `hasEntered` gate in `ADrawerContent` latched to `true` on the first open
and was never reset — only the inner drawer div unmounts on close, so the
component's setup scope (and its `hasEntered` ref) persists across open/close
cycles. On re-open the div mounted with `.a-drawer-opened` already applied,
and the `.a-drawer__content.a-drawer-opened[data-state='open'] { animation: none }`
override killed the slide-in. Now reset on every open edge via a
`flush: 'pre'` watch so the second paint still plays the entrance animation.

Also affects `@alikhalilll/a-responsive-popover` / `@alikhalilll/a-tel-input`
consumers — the country picker's bottom-sheet opened without animation on
every open after the first.
