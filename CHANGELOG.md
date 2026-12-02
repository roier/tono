# Changelog

All notable changes to **@roier/tono** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.1] - 2026-12-02

### Added
- **Coarse-pointer touch-device hover guard (`ignoreTouchHover`, default `true`)**: Automatically suppresses `hover` preset synthesis when `pointerover` originates from `pointerType === "touch"` or `(pointer: coarse)` devices, preventing mobile taps from double-firing `hover` + `click` sounds while keeping mouse/pen hover and click playback unaffected.
- Unit tests verifying touch `pointerover` suppression, `(pointer: coarse)` fallback handling, click preservation, mouse hover preservation, and `ignoreTouchHover: false` opt-out.

## [1.0.0] - 2026-12-01

### Added
- Initial public release of **Tono** with 8 zero-asset Web Audio presets (`hover-tick`, `stage-drop`, `switch`, `zoom-in`, `zoom-out`, `confirm`, `error`, `tap`).
- Dual distribution: drop-in jsDelivr CDN bundle (`dist/tono.min.js`) with delegated `tono="..."` / `data-tono="..."` + `tono-toggle` / `data-tono-toggle` HTML attributes, plus ESM + TypeScript declarations (`dist/index.mjs`, `dist/index.d.ts`).
- Automatic `AudioContext` gesture unlock, `prefers-reduced-motion: reduce` silencing, and `localStorage`-backed mute sync.
