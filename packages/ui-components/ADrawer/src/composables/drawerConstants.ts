/**
 * Numeric constants mirrored from vaul-vue's `constants.ts`. Kept at the
 * same values so an existing consumer's `closeThreshold`, `scrollLockTimeout`
 * opt-in produces identical behaviour across the two libraries.
 */
export const TRANSITION_DURATION_S = 0.5;
export const TRANSITION_EASE = [0.32, 0.72, 0, 1];
export const VELOCITY_THRESHOLD = 0.4;
export const CLOSE_THRESHOLD = 0.25;
export const SCROLL_LOCK_TIMEOUT = 100;
export const BORDER_RADIUS = 8;
export const NESTED_DISPLACEMENT = 16;
export const WINDOW_TOP_OFFSET = 26;
export const DRAG_CLASS = 'a-drawer-dragging';
