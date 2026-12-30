# Changelog

All notable changes to **@roier/tono** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.0] - 2026-12-30

### Added
- **Programmatic volume/pitch envelope & `BiquadFilterNode` options (`@roier/tono`, `@roier/tono/react`, `@roier/tono/vue`, `@roier/tono/svelte`)**:
  - Exported `TonoFilterOptions` (`type`, `frequency`, `Q`, `gain`) and extended `TonoPlayOptions` and `TonoToneSpec` with optional `attack`, `decay`, `pitchEnd`, and `filter` parameters for programmatic ADSR-style attack/decay shaping, pitch sweeps, and Web Audio `BiquadFilterNode` filtering (`lowpass`, `highpass`, `bandpass`, `peaking`, etc.) with automatic bounds clamping and `osc.onended` disconnect cleanup.
  - Updated `registerPreset()` tone specs and `TonoElementOptions` (`dist/element.mjs`) so custom presets and Vue/Svelte element bindings support per-tone envelopes, `pitchEnd`, and `filter` overrides cleanly in strict TypeScript (`strict: true`, `exactOptionalPropertyTypes: true`, zero `any`).
  - Added comprehensive unit tests in [`test/unit.test.mjs`](./test/unit.test.mjs) and a headless Chromium E2E test in [`test/browser.test.mjs`](./test/browser.test.mjs) verifying real `BiquadFilterNode` and `OscillatorNode` frequency ramp scheduling.
- **Interactive HTML recipes (`examples/`)**:
  - Added [`examples/README.md`](./examples/README.md), [`examples/navbar.md`](./examples/navbar.md), [`examples/segmented-switch.md`](./examples/segmented-switch.md), [`examples/form-validation.md`](./examples/form-validation.md), and [`examples/accessible-modal.md`](./examples/accessible-modal.md) with standalone HTML/CSS/JS recipes for tactile navigation bars, WAI-ARIA segmented switches with `data-tono-pitch` progression, accessible `confirm` / `error` form validation, and native `<dialog>` modal triggers.
  - Linked all recipes from [`README.md`](./README.md), added `"examples"` to `package.json` `files`, and added automated unit + headless Chromium verification in [`test/unit.test.mjs`](./test/unit.test.mjs) and [`test/browser.test.mjs`](./test/browser.test.mjs).

### Changed
- **Shared synth engine split (`src/engine.ts`)**: Extracted shared Web Audio oscillator/gain scheduling (`scheduleSynth`) and DOM engine (`createTonoEngine`) so `@roier/tono` ESM (`dist/index.mjs`) includes full programmatic DSP envelope/filter support while the drop-in CDN bundle (`dist/tono.min.js`) trims down to `5246 B` raw / `2559 B` gzipped (`<= 2.5 KB` budget).

## [1.4.1] - 2026-12-21

### Added
- **Build size telemetry & `sha384` SRI hash generator (`scripts/build.mjs`, `dist/sri.json`)**:
  - Updated `scripts/build.mjs` to compute and print an aligned raw / gzip (level 9) / brotli (quality 11) byte telemetry table and `sha384` Subresource Integrity hashes across all built artifacts (`dist/tono.min.js`, `dist/index.mjs`, `dist/react.mjs`, `dist/element.mjs`, `dist/vue.mjs`, `dist/svelte.mjs`), plus a ready-to-paste CDN `<script>` tag with `integrity` and `crossorigin="anonymous"`.
  - Emits [`dist/sri.json`](./dist/sri.json) (also exported as `@roier/tono/sri.json`) and adds automated unit tests verifying exact `raw`, `gzip`, `brotli`, `sha384` digests, the `<= 2.5 KB` (`2560 B`) gzipped budget, and parity with [`README.md`](./README.md).
- **No-code & platform integration guides (`guides/`)**:
  - Added [`guides/webflow.md`](./guides/webflow.md) covering Site Settings Head Code, Webflow Designer Custom Attributes (`data-tono`, `data-tono-volume`, `data-tono-pitch`, `data-tono-toggle`), CMS Collection Lists, Webflow Form `confirm` / `error` state observer, and strict CSP headers.
  - Added [`guides/framer.md`](./guides/framer.md) covering CDN Site Settings + `TonoOverrides.tsx` Code Overrides, typed `@roier/tono/react` Code Components (`useTono`, `useTonoMuted`), SPA route transitions, and strict CSP headers.
  - Added [`guides/shopify-liquid.md`](./guides/shopify-liquid.md) covering `layout/theme.liquid` (CDN and self-hosted `asset_url`), `config/settings_schema.json` sound pack selector, `snippets/tono-sound-toggle.liquid`, cart/variant/search annotations, and strict CSP / Core Web Vitals notes.
  - Linked all three guides from [`README.md`](./README.md) and included `guides` and `CHANGELOG.md` in `package.json` `files`.

### Changed
- **Core CDN bundle size trim**: Streamlined `globalThis` access, `closestEl()` optional chaining, `readStorage()` branching, and config defaults in `src/index.ts`, trimming `dist/tono.min.js` from `5450 B` raw / `2559 B` gzip down to `5367 B` raw / `2555 B` gzip (`2310 B` brotli).

## [1.4.0] - 2026-12-13

### Added
- **Per-element volume & pitch attribute modifiers**:
  - Added strictly typed `TonoAttrModifiers` interface and `parseTonoModifiers(rawVolume?, rawPitch?)` helper in `@roier/tono` with finite bounds validation (`volume` in `[0, 2]`, `pitch` in `[0.25, 4]`; invalid, non-finite, or out-of-bounds values are ignored cleanly).
  - Updated `bindDom()` and `@roier/tono/vue` / `@roier/tono/svelte` (`element.mjs`) to apply `tono-volume` / `data-tono-volume` and `tono-pitch` / `data-tono-pitch` modifiers automatically while keeping `dist/tono.min.js` within the `<= 2.5 KB` gzipped budget (`2.50 KB` gz / `2559 B`).
  - Added unit tests for `parseTonoModifiers()`, `bindDom()` attribute scaling/muting/bounds fallback, and framework element overrides, plus a headless Chromium integration test verifying real Web Audio `GainNode` and `OscillatorNode` scaling.

## [1.3.0] - 2026-12-09

### Added
- **Zero-dependency Vue 3 subpath (`@roier/tono/vue`)**:
  - Exported SSR-safe `vTono` directive (`mounted`, `updated`, `unmounted`, `getSSRProps`), `tonoPlugin`, `createTonoDirective(instance?)`, and `createTonoPlugin(instance?)` (`dist/vue.mjs` `0.46 KB` gzipped + `dist/vue.d.ts`).
  - Supports string shorthand (`v-tono="'stage-drop'"`), multi-event strings (`v-tono="'hover:hover-tick click:confirm'"`), Vue directive args/modifiers (`v-tono:hover="'tap'"`, `v-tono.focus="'switch'"`), custom presets registered via `registerPreset()`, reactive disabling (`false` / `null`), and structured options (`{ hover, click, focus, preset, event, volume, pitch, force, instance }`) with touch/coarse-pointer hover suppression.
- **Zero-dependency Svelte subpath (`@roier/tono/svelte`)**:
  - Exported `tono` Svelte action (`use:tono`), `createTonoAction(instance?)`, `tonoMuted`, and `createTonoMutedStore(instance?)` (`dist/svelte.mjs` `0.37 KB` gzipped + `dist/svelte.d.ts`).
  - `tonoMuted` implements Svelte's reactive store contract (`subscribe` emits synchronously and syncs live with `setMuted()` and `[tono-toggle]`) plus `setMuted()`, `toggleMuted()`, and `isMuted()` helpers.
- **Shared strict-TypeScript element binding (`dist/element.mjs` + `dist/element.d.ts`)**: Shared lifecycle binding helper backing `@roier/tono/vue` and `@roier/tono/svelte` without bloating `dist/tono.min.js` (`2.42 KB` gzipped).
- **Unit & headless Chromium integration tests**: Added `.d.ts` declaration parity checks, Vue/Svelte lifecycle & store unit tests, and native Chromium ESM browser verification for `@roier/tono/vue` and `@roier/tono/svelte`.

## [1.2.0] - 2026-12-02

### Added
- **GitHub Actions CI & `< 2.5 KB gz` size gate (`.github/workflows/ci.yml`)**: Runs strict `npm run typecheck`, `npm run build` (enforcing `dist/tono.min.js <= 2560 B` gzipped), `npm run test:unit`, and headless Chromium `npm run test:browser` across Node 20 and 22 on pushes to `main` and pull requests.
- **Curated sound packs (`editorial`, `mechanical`, `minimal`)**:
  - Exported strict `TonoPack = "editorial" | "mechanical" | "minimal"` type and `pack?: TonoPack` option on `TonoConfig` (`createTono({ pack: "mechanical" })`).
  - Added declarative `<script data-tono-pack="mechanical">` support to the CDN drop-in bundle (`dist/tono.min.js` stays at `2.42 KB` gzipped, under the `2.5 KB` gate).
- **Custom preset registration (`registerPreset`)**:
  - Exported `TonoToneSpec` and added `registerPreset(name: string, tones: readonly TonoToneSpec[]): void` on `TonoInstance`, top-level ESM exports, and `window.Tono`.
  - Registered presets work both programmatically via `play(name)` and declaratively via `tono="..."` / `data-tono="..."` when bound with `bindDom()`.
- **Web Audio & `AudioContext` lifecycle hardening**:
  - Recovers Safari/iOS `"interrupted"` `AudioContext` state alongside `"suspended"` (and recreates `"closed"` contexts cleanly) in `ensureCtx()`.
  - Disconnects both `OscillatorNode` and `GainNode` in `osc.onended` so rapid interaction bursts never leak audio graph nodes.
  - Suspends/resumes the active `AudioContext` automatically on `document.visibilitychange` when bound via `bindDom()` and removes the listener cleanly on `unbind()`.
- **Expanded accessibility & lifecycle test suites**: Added unit tests for all 3 sound packs, `registerPreset()`, `"interrupted"` recovery, `osc.onended` disconnect cleanup, and `visibilitychange` suspend/resume, plus headless Chromium tests for real `Tab`/`Shift+Tab` keyboard focus triggers, dynamic `prefers-reduced-motion: reduce` emulation toggling, simultaneous multi-`[tono-toggle]` sync, and `<script data-tono-pack="mechanical">`.

## [1.1.0] - 2026-12-02

### Added
- **Strict TypeScript foundation**: Added strict `tsconfig.json` (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `moduleResolution: "bundler"`), `npm run typecheck` (`tsc --noEmit`) wired into `npm test`, and build-time `.d.ts` generation for `dist/index.d.ts` and `dist/react.d.ts` with 1:1 export parity verification.
- **Thin zero-dependency React subpath (`@roier/tono/react`)**:
  - `useTono(instance?)` returns a referentially stable memoized `{ play, setMuted, isMuted, toggleMuted, presets }` controller for either the shared default instance or a custom `createTono()` instance.
  - `useTonoMuted(instance?)` returns a reactive mute boolean backed by React's `useSyncExternalStore` with SSR-safe `getServerSnapshot: () => false` and live updates whenever `setMuted()` or `[tono-toggle]` / `[data-tono-toggle]` changes mute state.
  - Ships as an optional subpath export (`dist/react.mjs` ~0.47 KB gzipped + `dist/react.d.ts`) with optional `react >= 18` peer dependency and `"use client"` directive, sharing the core singleton via `./index.mjs`.
- **Reactive mute subscriptions (`subscribe`)**: Added `subscribe(listener: (muted: boolean) => void): () => void` on `TonoInstance`, top-level ESM exports, and `window.Tono` while keeping `dist/tono.min.js` under the enforced `2.5 KB` gzipped budget (`2.23 KB` gzipped).
- **Expanded unit & browser test coverage**: Added unit tests for `subscribe()`, unsubscribe cleanup, `[tono-toggle]` notifications, `.d.ts` parity, and React hooks, plus a headless Chromium React 19 integration test verifying live `useTonoMuted()` sync.

## [1.0.1] - 2026-12-02

### Added
- **Coarse-pointer touch-device hover guard (`ignoreTouchHover`, default `true`)**: Automatically suppresses `hover` preset synthesis when `pointerover` originates from `pointerType === "touch"` or `(pointer: coarse)` devices, preventing mobile taps from double-firing `hover` + `click` sounds while keeping mouse/pen hover and click playback unaffected.
- Unit tests verifying touch `pointerover` suppression, `(pointer: coarse)` fallback handling, click preservation, mouse hover preservation, and `ignoreTouchHover: false` opt-out.

## [1.0.0] - 2026-12-01

### Added
- Initial public release of **Tono** with 8 zero-asset Web Audio presets (`hover-tick`, `stage-drop`, `switch`, `zoom-in`, `zoom-out`, `confirm`, `error`, `tap`).
- Dual distribution: drop-in jsDelivr CDN bundle (`dist/tono.min.js`) with delegated `tono="..."` / `data-tono="..."` + `tono-toggle` / `data-tono-toggle` HTML attributes, plus ESM + TypeScript declarations (`dist/index.mjs`, `dist/index.d.ts`).
- Automatic `AudioContext` gesture unlock, `prefers-reduced-motion: reduce` silencing, and `localStorage`-backed mute sync.
