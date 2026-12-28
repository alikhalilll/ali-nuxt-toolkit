# @alikhalilll/a-popover

Headless, [shadcn-vue](https://www.shadcn-vue.com) style Vue 3 popover built on
[`@floating-ui/vue`](https://floating-ui.com/) for positioning and in-package primitives (portal,
focus-scope, dismissable-layer, presence) owned in this workspace — zero `reka-ui` dependency, so
your app gets exactly one focus-scope stack regardless of what else is installed. Optional dim
overlay and scroll-lock.

Components: **`APopover`** (root) · **`APopoverTrigger`** · **`APopoverContent`** · **`APopoverOverlay`**.

## Install

```bash
pnpm add @alikhalilll/a-popover
```

## Styles

```ts
import '@alikhalilll/a-popover/styles.css';
```

## Usage

```vue
<script setup lang="ts">
import { APopover, APopoverTrigger, APopoverContent } from '@alikhalilll/a-popover';
</script>

<template>
  <APopover>
    <APopoverTrigger>Open</APopoverTrigger>
    <APopoverContent :overlay="true">
      <p class="text-popover-foreground">Popover body</p>
    </APopoverContent>
  </APopover>
</template>
```

## API

### `APopover` (root)

Props: `open` (`v-model:open`), `defaultOpen`, `modal`. Emits `update:open`.

### `APopoverContent`

Props: `side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `avoidCollisions`,
`sticky`, `hideWhenDetached`, `forceMount`, `asChild`, plus:

| Prop                | Type                      | Default | Description                                                     |
| ------------------- | ------------------------- | ------- | --------------------------------------------------------------- |
| `class`             | `HTMLAttributes['class']` | —       | Class on the content panel.                                     |
| `overlay`           | `boolean`                 | `false` | Dim the viewport behind the popover and capture outside clicks. |
| `overlayClass`      | `HTMLAttributes['class']` | —       | Class on the overlay layer.                                     |
| `overlayLockScroll` | `boolean`                 | `false` | Also lock page scroll (`body { overflow: hidden }`) while open. |

Emits: `escapeKeyDown`, `pointerDownOutside`, `focusOutside`, `interactOutside`,
`openAutoFocus`, `closeAutoFocus`.

The floating element exposes `--a-popover-content-available-height`,
`--a-popover-content-available-width`, `--a-popover-content-transform-origin`, and
`--a-popover-content-anchor-width` as CSS vars for `max-height` / transform-origin consumers.

### `APopoverTrigger`

Props: `asChild`.

### `APopoverOverlay`

The standalone dim layer (used internally by `overlay`): `class`, `lockScroll`.

## Auto-import

**Nuxt:**

```ts
export default defineNuxtConfig({
  modules: ['@alikhalilll/a-popover/nuxt'],
  css: ['@alikhalilll/a-popover/styles.css'],
});
```

**Vite:** register `@alikhalilll/a-popover/resolver` in `unplugin-vue-components`.

## License

MIT
