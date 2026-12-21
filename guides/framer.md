# Framer Integration Guide

Add subtle, zero-asset tactile UI micro-sounds to **Framer** sites using either **no-code Site Settings + Code Overrides** (via jsDelivr CDN, `~2.50 KB` gzipped) or **typed Framer Code Components** powered by `@roier/tono/react`.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read the engineering story at **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Option A: CDN Drop-In + Framer Code Override (Fastest)

Framer's visual property panel does not expose arbitrary `data-*` HTML attributes on standard Frames and Components. Loading Tono once in Site Settings and applying a tiny **Code Override** keeps your design workflow visual while using Tono's zero-overhead delegated DOM listener.

### 1. Add Tono in Framer Site Settings

Open **Site Settings -> General -> Custom Code -> End of `<head>` tag** and paste:

```html
<script
  defer
  data-tono-pack="editorial"
  src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
></script>
```

Swap `data-tono-pack` between `"editorial"` (default), `"mechanical"`, and `"minimal"` to match your Framer site's personality.

### 2. Create `TonoOverrides.tsx` in Assets -> Code

Create a new Code Override file named `TonoOverrides.tsx` in Framer's **Assets -> Code -> New File -> New Override**:

```tsx
import type { ComponentType } from "react";

interface TonoOverrideProps {
  "data-tono"?: string;
  "data-tono-volume"?: string;
  "data-tono-pitch"?: string;
  "data-tono-toggle"?: string;
}

function withTono<P extends object>(
  Component: ComponentType<P>,
  attrs: TonoOverrideProps,
): ComponentType<P> {
  return function TonoWrapped(props: P) {
    return <Component {...props} {...attrs} />;
  };
}

export function withHoverTick<P extends object>(Component: ComponentType<P>) {
  return withTono(Component, { "data-tono": "hover-tick" });
}

export function withStageDrop<P extends object>(Component: ComponentType<P>) {
  return withTono(Component, {
    "data-tono": "hover:hover-tick click:stage-drop focus:switch",
  });
}

export function withSwitch<P extends object>(Component: ComponentType<P>) {
  return withTono(Component, { "data-tono": "switch" });
}

export function withSoftTap<P extends object>(Component: ComponentType<P>) {
  return withTono(Component, {
    "data-tono": "tap",
    "data-tono-volume": "0.65",
  });
}

export function withMuteToggle<P extends object>(Component: ComponentType<P>) {
  return withTono(Component, { "data-tono-toggle": "" });
}
```

Select any Framer button, card, or navbar link, go to **Code Overrides** in the right-hand inspector, choose `TonoOverrides`, and pick `withHoverTick`, `withStageDrop`, `withSwitch`, `withSoftTap`, or `withMuteToggle`.

### Why SPA Route Transitions Work Out of the Box

Framer sites navigate client-side between pages and overlays. Because `window.Tono` attaches delegated listeners (`click`, `pointerover`, `focusin`, `pointerdown`, `keydown`, `touchstart`) on `document` once at startup, newly mounted Framer pages, modals, and variants work automatically without re-calling `bindDom()`.

---

## Option B: Typed Framer Code Components (`@roier/tono/react`)

For interactive Framer **Code Components** (custom sound toggles, interactive cards, pricing switches, or canvas tools), import `@roier/tono/react`. It ships with `"use client"` and uses React 18+'s `useSyncExternalStore` with `getServerSnapshot: () => false` so Framer's static pre-rendering never hits hydration mismatches.

### Accessible Sound Toggle Code Component (`TonoSoundToggle.tsx`)

Create a new Code Component in Framer (**Assets -> Code -> New File -> New Component**):

```tsx
import { addPropertyControls, ControlType } from "framer";
import { useTono, useTonoMuted } from "@roier/tono/react";

interface TonoSoundToggleProps {
  labelOn: string;
  labelOff: string;
  accentColor: string;
}

export function TonoSoundToggle({
  labelOn = "Sound On",
  labelOff = "Sound Off",
  accentColor = "#111111",
}: TonoSoundToggleProps) {
  const { play, toggleMuted } = useTono();
  const muted = useTonoMuted();

  const handleClick = () => {
    const nextMuted = toggleMuted();
    if (!nextMuted) {
      play("switch", { force: true });
    }
  };

  return (
    <button
      type="button"
      aria-pressed={muted}
      data-tono-muted={String(muted)}
      onClick={handleClick}
      style={{
        appearance: "none",
        border: `1px solid ${accentColor}`,
        background: muted ? "transparent" : accentColor,
        color: muted ? accentColor : "#ffffff",
        borderRadius: 999,
        padding: "8px 14px",
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      {muted ? labelOff : labelOn}
    </button>
  );
}

addPropertyControls(TonoSoundToggle, {
  labelOn: { type: ControlType.String, title: "On Label", defaultValue: "Sound On" },
  labelOff: { type: ControlType.String, title: "Off Label", defaultValue: "Sound Off" },
  accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#111111" },
});
```

> `useTonoMuted()` automatically stays in sync with any `[data-tono-toggle]` button on the page as well as `setMuted()` calls elsewhere in your app.

---

## Automatic Restraint on Framer Sites

- **Touch / mobile hover guard**: Framer breakpoints on phones/tablets often emit simulated hover events on tap. Tono suppresses `hover` presets whenever `pointerType === "touch"` or `(pointer: coarse)` matches, so mobile buttons never double-fire `hover` + `click`.
- **Reduced motion**: When a visitor enables `prefers-reduced-motion: reduce`, Tono stays silent automatically.
- **Tab backgrounding & Safari recovery**: Switching browser tabs suspends the `AudioContext` cleanly on `visibilitychange`, and iOS/Safari `"interrupted"` states recover automatically on the next user gesture.

---

## Strict Content-Security-Policy (CSP) Configuration

If you front your Framer site with Cloudflare Workers or a reverse proxy enforcing CSP:

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' https://cdn.jsdelivr.net;
```

- **Option A** loads Tono strictly as an external `<script defer>` from `cdn.jsdelivr.net` with declarative `data-tono` attributes — **no `unsafe-inline` or `unsafe-eval`** needed for Tono.
- **Option B** bundles `@roier/tono/react` directly into Framer's module output under `'self'`.
- **Zero `media-src`**: Tono synthesizes Web Audio oscillators in memory with zero audio asset requests.
