# Tono Roadmap

Planned milestones and incremental improvements for **[@roier/tono](https://github.com/roier/tono)** ([Live Playground](https://lab.roier.systems/tono) · [Engineering Story](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)).

> Every unchecked item below is scoped as a self-contained, strict TypeScript (`npm run typecheck`, `strict: true`, `exactOptionalPropertyTypes: true`) deliverable that keeps the core CDN bundle minimal (`<= 2.5 KB` gzipped), dependency-free, and respectful of user motion/audio preferences.

## CI, Size Budget & Quality

- [x] **GitHub Actions CI & `< 2.5 KB gz` size gate** — Add `.github/workflows/ci.yml` running `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run test:browser`, and enforcing the automated `<= 2.5 KB` gzipped CDN budget on every PR. *(Shipped in `v1.2.0`)*
- [x] **Keyboard focus & accessibility Playwright suite** — Expand `test/browser.test.mjs` to test `focus` attribute triggers, Tab/Shift+Tab navigation, dynamic `prefers-reduced-motion: reduce` toggling, and `aria-pressed` / `data-tono-muted` sync across multiple `[tono-toggle]` buttons. *(Shipped in `v1.2.0`)*
- [x] **Web Audio latency & `AudioContext` lifecycle hardening** — Handle Safari/iOS interrupted `AudioContext` recovery, tab visibility suspend/resume, and oscillator/gain disconnect cleanup on `osc.onended` cleanly in strict TypeScript without leaking audio graph nodes. *(Shipped in `v1.2.0`)*
- [x] **Strict TypeScript verification & export map checks** — Add strict `tsconfig.json`, `npm run typecheck` inside `npm test`, build-time `.d.ts` emission, and automated 1:1 declaration parity verification for `dist/index.d.ts` and `dist/react.d.ts`. *(Shipped in `v1.1.0`)*

## Sound Engine & Customization

- [x] **Curated sound packs (`editorial`, `mechanical`, `minimal`)** — Add strictly typed selectable acoustic packs via `createTono({ pack })` and `<script data-tono-pack="...">` while keeping `dist/tono.min.js` under the `2.5 KB` gzipped budget. *(Shipped in `v1.2.0`)*
- [ ] **Global master volume control & portfolio integration (`setVolume()`, `[tono-volume]`, `useTonoVolume()`)** — Add persistent master gain (`0..1` in `localStorage` with cross-tab sync), declarative `<input type="range" tono-volume>` slider binding, and `useTonoVolume()` in `@roier/tono/react` while keeping `dist/tono.min.js <= 2.5 KB` gzipped, and integrate the master volume control into the Roier portfolio.
- [x] **Programmatic volume/pitch envelope & biquad filter options** — Extend `TonoPlayOptions` with optional attack/decay envelope and biquad filter parameters alongside the `registerPreset(name, tones)` custom preset API shipped in `v1.2.0`. *(Shipped in `v1.5.0`)*
- [x] **Per-element volume & pitch attribute modifiers** — Support strictly typed optional inline attribute modifiers (e.g., `data-tono-volume="0.6"`, `data-tono-pitch="1.1"`) with strict bounds validation and unit tests in `test/unit.test.mjs`. *(Shipped in `v1.4.0`)*
- [x] **Coarse-pointer touch-device hover guard** — Automatically suppress `hover` preset playback on touch taps (`pointer: coarse` / touch `pointerType`) so mobile buttons never double-fire `hover` + `click` sounds. *(Shipped in `v1.0.1`)*

## Framework Helpers, Guides & Examples

- [x] **Thin React helper (`@roier/tono/react`)** — Zero-dependency `useTono()` hook and `useTonoMuted()` subscription (via `useSyncExternalStore` + `subscribe()`) as an optional subpath export with strict TypeScript declarations, unit tests, and Chromium React integration tests. *(Shipped in `v1.1.0`)*
- [x] **Thin Vue & Svelte helpers (`@roier/tono/vue`, `@roier/tono/svelte`)** — Ship strictly typed `v-tono` Vue directive and `use:tono` Svelte action as minimal subpath exports backed by the core engine with emitted `.d.ts` declarations. *(Shipped in `v1.3.0`)*
- [x] **No-code integration guides (`guides/webflow.md`, `guides/framer.md`, `guides/shopify-liquid.md`)** — Add copy-paste production guides covering CDN script tags, `data-tono` attributes, mute toggles, and strict CSP configuration for Webflow, Framer, and Shopify Liquid themes. *(Shipped)*
- [x] **Interactive HTML recipes (`examples/*.md`)** — Add standalone examples for tactile navigation bars, segmented switches, form validation feedback (`confirm` / `error`), and accessible modal triggers. *(Shipped)*

## Distribution & Releases

- [x] **Build size telemetry & SRI hash generator** — Update `scripts/build.mjs` to print raw/gzip/brotli byte tables for `dist/tono.min.js`, `dist/index.mjs`, and `dist/react.mjs` and generate `sha384` Subresource Integrity hashes for CDN embeds. *(Shipped in `v1.4.1`)*
- [x] **`CHANGELOG.md` & `v1.1.0` jsDelivr release** — Maintain Keep a Changelog `CHANGELOG.md`, bump `package.json` to `1.1.0`, update README CDN links, and tag & publish GitHub Release `v1.1.0`. *(Shipped in `v1.1.0`)*
