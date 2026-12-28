/**
 * Re-export Vue 3.5's SSR-stable `useId`. Kept behind our own export so
 * consumers depend on `@alikhalilll/a-ui-base` rather than on a specific Vue
 * minor — if we ever need to swap it for a custom counter (e.g. to match a
 * legacy reka-ui id scheme in migration docs) we only change this file.
 */
export { useId } from 'vue';
