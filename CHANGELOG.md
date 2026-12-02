# Changelog

All notable changes to **@roier/tono** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
