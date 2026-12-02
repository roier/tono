# Tono Roadmap

Planned milestones and incremental improvements for **[@roier/tono](https://github.com/roier/tono)** ([Live Playground](https://lab.roier.systems/tono) · [Engineering Story](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)).

> Every unchecked item below is scoped as a self-contained, testable deliverable that keeps the core CDN bundle minimal, dependency-free, and respectful of user motion/audio preferences.

## CI, Size Budget & Quality

- [ ] **GitHub Actions CI & `< 2.5 KB gz` size gate** — Add `.github/workflows/ci.yml` running `npm run build`, `npm run test:unit`, `npm run test:browser`, and an automated gzip size check that fails if `dist/tono.min.js` exceeds `2.5 KB` gzipped.
- [ ] **Keyboard focus & accessibility Playwright suite** — Expand `test/browser.test.mjs` to test `focus` attribute triggers, Tab/Shift+Tab navigation, dynamic `prefers-reduced-motion: reduce` toggling, and `aria-pressed` / `data-tono-muted` sync across multiple `[tono-toggle]` buttons.
- [ ] **Web Audio latency & `AudioContext` lifecycle hardening** — Handle Safari/iOS interrupted `AudioContext` recovery, tab visibility suspend/resume, and rapid burst throttling cleanly without leaking oscillator or gain nodes.
- [ ] **Strict TypeScript verification & export map checks** — Add `tsconfig.json` and `npm run typecheck`, verifying `.d.ts` parity and package `exports` resolution across Node, Bun, and Vite.

## Sound Engine & Customization

- [ ] **Curated sound packs (`editorial`, `mechanical`, `minimal`)** — Add selectable acoustic packs via `createTono({ pack })` and `<script data-tono-pack="...">` while keeping the default pack byte-minimal and tree-shakeable.
- [ ] **Programmatic volume/pitch envelope & custom preset registration** — Expose `registerPreset(name, tones)` and optional attack/decay envelope and biquad filter parameters in `TonoPlayOptions` so teams can craft branded micro-sounds directly in Web Audio.
- [ ] **Per-element volume & pitch attribute modifiers** — Support optional inline attribute modifiers (e.g., `data-tono-volume="0.6"`, `data-tono-pitch="1.1"`) with strict bounds validation and unit tests in `test/unit.test.mjs`.
- [x] **Coarse-pointer touch-device hover guard** — Automatically suppress `hover` preset playback on touch taps (`pointer: coarse` / touch `pointerType`) so mobile buttons never double-fire `hover` + `click` sounds. *(Shipped in `v1.0.1`)*

## Framework Helpers, Guides & Examples

- [ ] **Thin React helper (`@roier/tono/react`)** — Add a zero-dependency `useTono()` hook and `useTonoMuted()` subscription (via `useSyncExternalStore`) as an optional subpath export with TypeScript declarations and unit tests.
- [ ] **Thin Vue & Svelte helpers (`@roier/tono/vue`, `@roier/tono/svelte`)** — Ship a `v-tono` Vue directive and `use:tono` Svelte action as minimal subpath exports backed by the core engine.
- [ ] **No-code integration guides (`guides/webflow.md`, `guides/framer.md`, `guides/shopify-liquid.md`)** — Add copy-paste production guides covering CDN script tags, `data-tono` attributes, mute toggles, and strict CSP configuration for Webflow, Framer, and Shopify Liquid themes.
- [ ] **Interactive HTML recipes (`examples/*.md`)** — Add standalone examples for tactile navigation bars, segmented switches, form validation feedback (`confirm` / `error`), and accessible modal triggers.

## Distribution & Releases

- [ ] **Build size telemetry & SRI hash generator** — Update `scripts/build.mjs` to print raw/gzip/brotli byte tables for `dist/tono.min.js` and `dist/index.mjs` and generate `sha384` Subresource Integrity hashes for CDN embeds.
- [ ] **`CHANGELOG.md` & `v1.1.0` faster jsDelivr release** — Add a Keep a Changelog `CHANGELOG.md`, bump `package.json` to `1.1.0`, update README CDN links, and tag `v1.1.0`.
