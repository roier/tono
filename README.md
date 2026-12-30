<p align="center">
  <img src="./assets/banner.svg" alt="Tono — Tactile Web Audio micro-sound UI kit by Roier Lab" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/roier/tono/actions/workflows/ci.yml"><img src="https://github.com/roier/tono/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
</p>

<p align="center">
  <a href="https://lab.roier.systems/tono"><strong>Live Interactive Playground</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://blog.roier.systems/tono-tactile-web-audio-ui-kit"><strong>How It Was Built (Engineering Story)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://lab.roier.systems"><strong>Full Roier Lab Suite</strong></a>
</p>

# Tono

**Tactile Web Audio micro-sound UI kit — 1-line CDN + HTML attributes, ESM, or React hooks, 0 KB external audio assets.**

Tono synthesizes subtle, physical UI micro-sounds directly in the browser using the native Web Audio API. No `.mp3` files, no network waterfalls, no runtime dependencies, strict TypeScript declarations, and **`~2.5 KB` gzipped**.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read the engineering deep dive: **[How Tono Was Built](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Quick Start (No-Code / CDN Drop-In)

Add one `<script>` tag and annotate any element with `tono="..."` or `data-tono="..."`:

```html
<script defer src="https://cdn.jsdelivr.net/gh/roier/tono@1.5.0/dist/tono.min.js"></script>
```

Or pin with Subresource Integrity (`sha384`, generated in [`dist/sri.json`](./dist/sri.json)):

```html
<script
  defer
  src="https://cdn.jsdelivr.net/gh/roier/tono@1.5.0/dist/tono.min.js"
  integrity="sha384-XSQsGXXSpi61GfaFzZg00uk6yoEGCH2wysolTpYkWSSb4SLvwxw1xxXq+mBz9uEX"
  crossorigin="anonymous"
></script>
```

Choose a curated sound pack (`editorial`, `mechanical`, or `minimal`) directly on the script tag:

```html
<script defer data-tono-pack="mechanical" src="https://cdn.jsdelivr.net/gh/roier/tono@1.5.0/dist/tono.min.js"></script>
```

### HTML Attribute Ergonomics

```html
<!-- Hover shorthand (auto-binds to pointerenter, cleanly throttled) -->
<a href="/work" tono="hover-tick">Case Studies</a>

<!-- Click shorthand -->
<button tono="stage-drop">Launch</button>
<button data-tono="confirm">Save Changes</button>

<!-- Multi-event syntax (hover, click, focus) -->
<button tono="hover:hover-tick click:stage-drop focus:switch">
  Deploy Release
</button>

<!-- Per-element volume [0, 2] & pitch [0.25, 4] modifiers -->
<button data-tono="confirm" data-tono-volume="0.6" data-tono-pitch="1.1">
  Soft Bright Confirm
</button>

<!-- Zero-JS mute toggle (persists to localStorage, syncs aria-pressed & data-tono-muted) -->
<button type="button" tono-toggle>Sound</button>
```

> Both `tono` / `data-tono` and `tono-toggle` / `data-tono-toggle` are supported so you can stay strictly HTML-valid or keep markup terse.

### Automatic Restraint

- **Gesture unlock & iOS recovery**: Resumes `AudioContext` cleanly on the first pointer, keyboard, or touch gesture, recovers Safari/iOS `"interrupted"` states automatically, disconnects oscillator/gain nodes on `osc.onended`, and suspends/resumes cleanly on `document.visibilitychange`.
- **Reduced motion**: Automatically silences when `prefers-reduced-motion: reduce` is enabled (unless explicitly overridden).
- **Touch hover guard**: Automatically suppresses `hover` presets on touch / `(pointer: coarse)` taps so mobile buttons never double-fire `hover` + `click` sounds (opt out via `createTono({ ignoreTouchHover: false })`).
- **Persistent mute**: Clicking any `[tono-toggle]` or `[data-tono-toggle]` toggles mute, saves to `localStorage` (`tono:muted`), notifies `subscribe()` listeners, and updates `aria-pressed` + `data-tono-muted` on every toggle button and `<html>`.
- **Manual init**: Add `data-tono-manual` to the CDN `<script>` tag if you prefer to call `window.Tono.bindDom()` yourself.

---

## Developer Usage (ESM + Strict TypeScript)

```bash
npm install github:roier/tono
```

```ts
import {
  play,
  createTono,
  registerPreset,
  setMuted,
  isMuted,
  subscribe,
  bindDom,
  TONO_PRESETS,
} from "@roier/tono";

// Trigger a preset directly (supports volume/pitch, attack/decay, pitchEnd sweep, and BiquadFilterNode)
play("stage-drop");
play("confirm", {
  volume: 0.8,
  pitch: 1.0,
  pitchEnd: 1.25,
  attack: 0.02,
  decay: 0.18,
  filter: { type: "lowpass", frequency: 1400, Q: 1.8 },
});

// Register a custom branded micro-sound (works with play() and tono="..." attributes)
registerPreset("brand-chime", [
  { f0: 520, f1: 780, d: 0.06, g: 0.03, t: "sine", filter: { type: "bandpass", frequency: 1100, Q: 2.0 } },
  { f0: 780, f1: 1040, d: 0.08, g: 0.022, t: "triangle", w: 0.04, attack: 0.015, decay: 0.09 },
]);
play("brand-chime");

// Delegate HTML attributes inside a specific container
const unbind = bindDom(document.querySelector("#app")!);

// Control and observe mute state programmatically
const unsubscribe = subscribe((muted) => {
  console.log("Sound muted:", muted);
});
setMuted(true);
console.log(isMuted()); // true
unsubscribe();

// Or create an isolated instance with a curated sound pack
const studio = createTono({
  pack: "mechanical", // "editorial" (default) | "mechanical" | "minimal"
  volume: 0.75,
  hoverThrottleMs: 80,
  respectReducedMotion: true,
  storageKey: "studio:sound",
});
studio.play("tap");
```

---

## React Helper (`@roier/tono/react`)

An optional, zero-dependency React 18+ subpath (`~0.47 KB` gzipped, `"use client"` ready) built on `useSyncExternalStore` for SSR-safe reactive mute state:

```tsx
import { useTono, useTonoMuted } from "@roier/tono/react";

export function SoundControls() {
  const { play, toggleMuted } = useTono();
  const muted = useTonoMuted(); // SSR-safe (false on server), live-syncs with setMuted() & [tono-toggle]

  return (
    <div>
      <button type="button" onClick={() => play("confirm")}>
        Save Changes
      </button>
      <button type="button" aria-pressed={muted} onClick={toggleMuted}>
        {muted ? "Sound Off" : "Sound On"}
      </button>
    </div>
  );
}
```

Both `useTono(instance?)` and `useTonoMuted(instance?)` also accept a custom `TonoInstance` created via `createTono()` when you need isolated mute state per widget or workspace.

---

## Vue 3 Directive (`@roier/tono/vue`)

Zero-dependency Vue 3 directive (`~0.46 KB` gzipped, SSR-safe via `getSSRProps()`) with `<script setup>` auto-registration and a global `tonoPlugin`:

```vue
<script setup lang="ts">
import { vTono } from "@roier/tono/vue";
</script>

<template>
  <button v-tono="'stage-drop'">Launch</button>
  <button v-tono:hover="'tap'">Hover Tap</button>
  <button v-tono="{ click: 'confirm', hover: 'hover-tick', volume: 0.8 }">
    Save Changes
  </button>
</template>
```

Or register `v-tono` globally via `app.use(tonoPlugin)` (or `createTonoPlugin(instance)` for a custom sound pack).

---

## Svelte Action & Store (`@roier/tono/svelte`)

Zero-dependency Svelte 4/5 action and reactive store (`~0.37 KB` gzipped):

```svelte
<script lang="ts">
  import { tono, tonoMuted } from "@roier/tono/svelte";
</script>

<button use:tono={"stage-drop"}>Launch</button>
<button use:tono={{ click: "confirm", hover: "hover-tick" }}>Save</button>
<button type="button" aria-pressed={$tonoMuted} on:click={() => tonoMuted.toggleMuted()}>
  {$tonoMuted ? "Sound Off" : "Sound On"}
</button>
```

---

## No-Code & Platform Integration Guides

Step-by-step production guides covering CDN `<script defer>` placement, `data-tono` / `data-tono-toggle` attributes, strict Content-Security-Policy (CSP) headers, and platform-specific wiring:

- **[Webflow Integration Guide](./guides/webflow.md)** — Site Settings Head Code, Designer Custom Attributes, CMS Collection Lists, Webflow Form `confirm` / `error` observer, and strict CSP.
- **[Framer Integration Guide](./guides/framer.md)** — Site Settings CDN + `TonoOverrides.tsx` Code Overrides, typed `@roier/tono/react` Code Components (`useTono`, `useTonoMuted`), SPA route transitions, and strict CSP.
- **[Shopify Liquid Integration Guide](./guides/shopify-liquid.md)** — `layout/theme.liquid`, Theme Editor sound-pack settings (`config/settings_schema.json`), `snippets/tono-sound-toggle.liquid`, Dawn/Horizon cart & variant cues, and strict CSP / CWV notes.

### Interactive HTML Recipes (`examples/`)

Standalone, copy-paste HTML/CSS/JS recipes (also verified in headless Chromium via `npm run test:browser`):

- **[All Interactive Recipes](./examples/README.md)** — Shared SRI CDN snippet, restraint guidelines, and pattern matrix.
- **[Tactile Navigation Bar](./examples/navbar.md)** — Sticky header with `hover:hover-tick focus:switch`, dynamic `zoom-in`/`zoom-out` menu disclosure, `stage-drop` CTA, and `[data-tono-toggle]`.
- **[Segmented Switch & Tablist](./examples/segmented-switch.md)** — WAI-ARIA `tablist` with roving `tabindex`, `ArrowLeft`/`ArrowRight` keyboard switching, and pitch-stepped `switch` (`data-tono-pitch`).
- **[Form Validation Feedback](./examples/form-validation.md)** — Constraint validation (`confirm` / `error`), `aria-live="polite"` status banner, and silent typing.
- **[Accessible Modal Triggers](./examples/accessible-modal.md)** — Native `<dialog>` (`showModal()`), `zoom-in` / `zoom-out` on open, close, backdrop, and `Escape`, and `confirm` action.

---

## Presets

| Preset | Default Event | Acoustic Character | Best For |
| :--- | :--- | :--- | :--- |
| `hover-tick` | `hover` | Crisp 28ms triangle micro-tick (820 -> 620 Hz) | Cards, nav links, dense interactive grids |
| `stage-drop` | `click` | Soft landing thock + subtle glass ping | Primary CTAs, card drops, modal confirms |
| `switch` | `click` | Clean upward sine chirp (587 -> 740 Hz) | Toggles, tabs, segmented controls |
| `zoom-in` | `click` | Smooth rising sine glide (440 -> 660 Hz) | Expanding previews, map/canvas zoom in |
| `zoom-out` | `click` | Smooth descending sine glide (520 -> 330 Hz) | Closing previews, map/canvas zoom out |
| `confirm` | `click` | Warm C-major triad shimmer (C5 -> E5 -> G5) | Checkout, form saved, task completion |
| `error` | `click` | Muted double downward triangle bump | Validation errors, blocked actions |
| `tap` | `click` | Soft dual-body mechanical tap | Secondary buttons, pills, chips |

### Sound Packs (`TonoPack`)

| Pack | Character | Usage |
| :--- | :--- | :--- |
| `editorial` *(default)* | Balanced warm triangle + sine editorial cues | `createTono({ pack: "editorial" })` / default CDN |
| `mechanical` | Crisper, shorter, higher-pitched tactile clicks | `createTono({ pack: "mechanical" })` / `<script data-tono-pack="mechanical">` |
| `minimal` | Ultra-soft muted pure sine micro-cues | `createTono({ pack: "minimal" })` / `<script data-tono-pack="minimal">` |

---

## API Reference

### Core (`@roier/tono`)

- `play(preset, opts?)` — Synthesizes a built-in or custom registered preset. `opts` (`TonoPlayOptions`): `{ volume?: number; pitch?: number; pitchEnd?: number; attack?: number; decay?: number; filter?: TonoFilterOptions; force?: boolean }` (envelope, `pitchEnd`, and `BiquadFilterNode` options apply in ESM/framework subpaths; CDN drop-in keeps the core `< 2.5 KB` gzipped synth).
- `registerPreset(name, tones)` — Registers a custom multi-tone preset (`readonly TonoToneSpec[]`, each tone optionally accepting `attack`, `decay`, and `filter`) usable via `play(name)` and `tono="..."` attributes.
- `createTono(config?)` — Returns an isolated instance `{ play, registerPreset, setMuted, isMuted, subscribe, bindDom, presets }`. Supports `pack?: "editorial" | "mechanical" | "minimal"`.
- `setMuted(muted)` — Updates mute state, persists to `localStorage`, notifies `subscribe()` listeners, and syncs `[tono-toggle]` DOM attributes.
- `isMuted()` — Returns current mute state.
- `subscribe(listener)` — Subscribes `(muted: boolean) => void` to mute state transitions and returns an unsubscribe cleanup function.
- `bindDom(root?)` — Attaches delegated event listeners (including `visibilitychange` suspend/resume) on `root` (defaults to `document`) and returns a cleanup function.
- `parseTonoAttr(raw)` — Parses a `tono` / `data-tono` attribute string into an event-to-preset map.
- `parseTonoModifiers(rawVolume?, rawPitch?)` — Parses and bounds-validates `tono-volume` / `data-tono-volume` (`[0, 2]`) and `tono-pitch` / `data-tono-pitch` (`[0.25, 4]`) into a `TonoAttrModifiers` object.
- `TONO_PRESETS` — Frozen tuple of all 8 built-in preset names.

### React (`@roier/tono/react`)

- `useTono(instance?)` — Returns a memoized `{ play, setMuted, isMuted, toggleMuted, presets }` object.
- `useTonoMuted(instance?)` — Subscribes to mute state via `useSyncExternalStore` (`getServerSnapshot: () => false`) and re-renders whenever `setMuted()` or `[tono-toggle]` updates mute state.

### Vue (`@roier/tono/vue`)

- `vTono` — Vue 3 directive (`mounted`, `updated`, `unmounted`, `getSSRProps`) supporting preset strings, multi-event strings, `:hover`/`:click`/`:focus` args or modifiers, `false`/`null` disabling, and `{ hover, click, focus, preset, event, volume, pitch, pitchEnd, attack, decay, filter, force, instance }` options.
- `tonoPlugin` / `createTonoPlugin(instance?)` — Registers `v-tono` globally via `app.use(tonoPlugin)`.
- `createTonoDirective(instance?)` — Returns a `v-tono` directive bound to a custom `createTono()` instance.

### Svelte (`@roier/tono/svelte`)

- `tono` / `createTonoAction(instance?)` — Svelte `use:tono` action supporting reactive `update()` and `destroy()` cleanup for preset strings and `{ hover, click, focus, preset, event, volume, pitch, pitchEnd, attack, decay, filter, force, instance }` options.
- `tonoMuted` / `createTonoMutedStore(instance?)` — Svelte-compatible reactive store (`subscribe`, `setMuted`, `toggleMuted`, `isMuted`) synced live with `setMuted()` and `[tono-toggle]`.

---

## Development & Verification

```bash
npm run typecheck    # Runs strict tsgo --noEmit across src/
npm run build        # Builds dist/tono.min.js (<= 2.5 KB gz gate), ESM subpaths, dist/*.d.ts & SRI telemetry (dist/sri.json)
npm run test:unit    # Runs parser, preset, mute, subscribe, React, Vue, Svelte & .d.ts parity unit tests
npm run test:browser # Runs headless Chromium E2E tests (CDN + live React 19, Vue & Svelte adapters)
npm test             # Runs typecheck + build + unit + browser tests
```

---

## Part of [Roier Lab](https://lab.roier.systems)

Explore the sibling open-source tools in the **[Roier Lab Suite](https://lab.roier.systems)**:

| Tool | What It Does | Live Demo | GitHub |
| :--- | :--- | :--- | :--- |
| **Faro** | Strips legacy JS polyfills from Cloudflare Web Analytics beacon for 100/100 Lighthouse | [lab.roier.systems/faro](https://lab.roier.systems/faro) | [roier/faro](https://github.com/roier/faro) |
| **Axon** | Declarative YAML/JSON interactive isometric architecture diagrams for React | [lab.roier.systems/axon](https://lab.roier.systems/axon) | [roier/axon](https://github.com/roier/axon) |
| **Tipo** | Zero-CLS self-hosted font metric & CSS fallback override generator | [lab.roier.systems/tipo](https://lab.roier.systems/tipo) | [roier/tipo](https://github.com/roier/tipo) |

## License

MIT — © 2026 [Roier](https://lab.roier.systems/tono)
