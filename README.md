<p align="center">
  <img src="./assets/banner.svg" alt="Tono — Tactile Web Audio micro-sound UI kit by Roier Lab" width="100%" />
</p>

<p align="center">
  <a href="https://lab.roier.systems/tono"><strong>Live Interactive Playground</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://blog.roier.systems/tono-tactile-web-audio-ui-kit"><strong>How It Was Built (Engineering Story)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://lab.roier.systems"><strong>Full Roier Lab Suite</strong></a>
</p>

# Tono

**Tactile Web Audio micro-sound UI kit — 1-line CDN + HTML attributes or ESM, 0 KB external audio assets.**

Tono synthesizes subtle, physical UI micro-sounds directly in the browser using the native Web Audio API. No `.mp3` files, no network waterfalls, no dependencies, and **`~2.1 KB` gzipped**.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read the engineering deep dive: **[How Tono Was Built](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Quick Start (No-Code / CDN Drop-In)

Add one `<script>` tag and annotate any element with `tono="..."` or `data-tono="..."`:

```html
<script defer src="https://cdn.jsdelivr.net/gh/roier/tono@1.0.1/dist/tono.min.js"></script>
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

<!-- Zero-JS mute toggle (persists to localStorage, syncs aria-pressed & data-tono-muted) -->
<button type="button" tono-toggle>Sound</button>
```

> Both `tono` / `data-tono` and `tono-toggle` / `data-tono-toggle` are supported so you can stay strictly HTML-valid or keep markup terse.

### Automatic Restraint

- **Gesture unlock**: Resumes `AudioContext` cleanly on the first pointer, keyboard, or touch gesture.
- **Reduced motion**: Automatically silences when `prefers-reduced-motion: reduce` is enabled (unless explicitly overridden).
- **Touch hover guard**: Automatically suppresses `hover` presets on touch / `(pointer: coarse)` taps so mobile buttons never double-fire `hover` + `click` sounds (opt out via `createTono({ ignoreTouchHover: false })`).
- **Persistent mute**: Clicking any `[tono-toggle]` or `[data-tono-toggle]` toggles mute, saves to `localStorage` (`tono:muted`), and updates `aria-pressed` + `data-tono-muted` on every toggle button and `<html>`.
- **Manual init**: Add `data-tono-manual` to the CDN `<script>` tag if you prefer to call `window.Tono.bindDom()` yourself.

---

## Developer Usage (ESM + TypeScript)

```bash
npm install github:roier/tono
```

```ts
import { play, createTono, setMuted, isMuted, bindDom, TONO_PRESETS } from "@roier/tono";

// Trigger a preset directly
play("stage-drop");
play("confirm", { volume: 0.8, pitch: 1.05 });

// Delegate HTML attributes inside a specific container
const unbind = bindDom(document.querySelector("#app")!);

// Control mute state programmatically
setMuted(true);
console.log(isMuted()); // true

// Or create an isolated instance with custom defaults
const studio = createTono({
  volume: 0.75,
  hoverThrottleMs: 80,
  respectReducedMotion: true,
  storageKey: "studio:sound",
});
studio.play("tap");
```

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

---

## API Reference

- `play(preset, opts?)` — Synthesizes a preset. `opts`: `{ volume?: number; pitch?: number; force?: boolean }`.
- `createTono(config?)` — Returns an isolated instance `{ play, setMuted, isMuted, bindDom, presets }`.
- `setMuted(muted)` — Updates mute state, persists to `localStorage`, and syncs `[tono-toggle]` DOM attributes.
- `isMuted()` — Returns current mute state.
- `bindDom(root?)` — Attaches delegated event listeners on `root` (defaults to `document`) and returns a cleanup function.
- `TONO_PRESETS` — Frozen tuple of all 8 preset names.

---

## Development & Verification

```bash
npm run build        # Builds dist/tono.min.js (IIFE) + dist/index.mjs + dist/index.d.ts
npm run test:unit    # Runs parser, preset, mute & reduced-motion unit tests
npm run test:browser # Runs headless Chromium E2E test against demo/index.html
npm test             # Runs build + unit + browser tests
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
