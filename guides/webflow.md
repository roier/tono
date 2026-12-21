# Webflow Integration Guide

Add subtle, zero-asset tactile UI micro-sounds to any **Webflow** site with a single `<script defer>` tag and native Webflow **Custom Attributes** (`data-tono`, `data-tono-volume`, `data-tono-pitch`, `data-tono-toggle`) — keeping **`~2.50 KB` gzipped** JS and **0 KB** of `.mp3` / `.wav` audio files.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read the engineering story at **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## 1. Add Tono to Webflow Site Settings

1. In Webflow, open **Site Settings -> Custom Code -> Head Code** (recommended with `defer`, so parsing never blocks First Paint or LCP).
2. Paste the pinned jsDelivr CDN script tag:

```html
<!-- Tono tactile Web Audio UI kit (~2.50 KB gz, 0 KB external audio) -->
<script
  defer
  src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
></script>
```

3. *(Optional)* Choose a curated sound pack (`editorial` default, `mechanical`, or `minimal`) via `data-tono-pack`:

```html
<script
  defer
  data-tono-pack="mechanical"
  src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
></script>
```

4. Publish your site to `*.webflow.io` or your custom domain.

> **Designer vs. Published Site**: Webflow does not execute Custom Code inside the Designer canvas. Test audio cues on your published `*.webflow.io` staging URL or live domain.

---

## 2. Annotate Elements in the Webflow Designer

Select any element in the Webflow Designer, open **Element Settings (D) -> Custom Attributes**, and add standard HTML5 `data-*` attributes (Webflow allows any `data-*` attribute directly without custom embeds):

| Use Case | Webflow Element | Custom Attribute Name | Value |
| :--- | :--- | :--- | :--- |
| Primary CTA / Hero button | Button / Link Block | `data-tono` | `hover:hover-tick click:stage-drop` |
| Nav links & CMS cards | Navbar Link / Card Link | `data-tono` | `hover-tick` |
| Tabs / FAQ accordions / switches | Tab Link / Toggle | `data-tono` | `switch` |
| Lightbox / modal open trigger | Trigger Button | `data-tono` | `zoom-in` |
| Modal / drawer close button | Close Button | `data-tono` | `zoom-out` |
| Keyboard-accessible focus cue | Interactive Link / Input | `data-tono` | `hover:hover-tick focus:switch` |
| Softer secondary button | Secondary Button | `data-tono` / `data-tono-volume` | `tap` / `0.6` |
| Brighter micro-accent | Badge / Pill | `data-tono` / `data-tono-pitch` | `tap` / `1.15` |
| Persistent Mute / Unmute button | Button | `data-tono-toggle` | *(leave empty or `""`)* |

> **Bounds validation**: `data-tono-volume` accepts finite numbers in `[0, 2]` and `data-tono-pitch` accepts finite numbers in `[0.25, 4]`. Invalid or out-of-bounds values are ignored cleanly without throwing.

---

## 3. Production Recipes for Webflow Components

### Accessible Persistent Sound Toggle (`data-tono-toggle`)

Add a `<button>` (or Webflow Button element) in your Navbar or Footer with the custom attribute `data-tono-toggle`:

```html
<button type="button" class="sound-toggle" data-tono-toggle>
  <span class="sound-label-on">Sound: On</span>
  <span class="sound-label-off">Sound: Off</span>
</button>
```

Tono automatically:
- Persists the user's choice in `localStorage` under `tono:muted`.
- Updates `aria-pressed="true" | "false"` and `data-tono-muted="true" | "false"` on **every** `[data-tono-toggle]` button and on `<html>`.
- Plays `"switch"` automatically when unmuting (unless the toggle element itself carries a custom `data-tono` attribute).

Style the muted and unmuted states with pure CSS in **Head Code** or a Webflow Embed — no extra JavaScript required:

```css
<style>
  [data-tono-toggle] .sound-label-off {
    display: none;
  }
  [data-tono-toggle][data-tono-muted="true"] .sound-label-on {
    display: none;
  }
  [data-tono-toggle][data-tono-muted="true"] .sound-label-off {
    display: inline;
  }
</style>
```

### Webflow CMS Collection Lists & Touch Restraint

When you place `data-tono="hover-tick"` on a **Collection Item** link inside a CMS grid:
- Tono uses a single delegated `pointerover` listener on `document` — adding 100 CMS cards creates **zero extra listeners**.
- Rapid cursor sweeps across cards are automatically throttled (`hoverThrottleMs: 65`).
- Mobile taps (`pointerType === "touch"` or `(pointer: coarse)`) automatically suppress `hover` sounds so touch users never double-fire `hover` + `click`.
- Users with `prefers-reduced-motion: reduce` enabled at the OS level are automatically silenced.

### Webflow Forms (`confirm` / `error` Feedback)

Native Webflow forms toggle `.w-form-done` and `.w-form-fail` visibility after an async submission. Add this small snippet in **Site Settings -> Custom Code -> Footer Code** to trigger `confirm` on success and `error` on failure:

```html
<script>
  document.addEventListener("DOMContentLoaded", () => {
    for (const wrapper of document.querySelectorAll(".w-form")) {
      const done = wrapper.querySelector(".w-form-done");
      const fail = wrapper.querySelector(".w-form-fail");
      const observer = new MutationObserver(() => {
        if (done && getComputedStyle(done).display !== "none") {
          window.Tono?.play("confirm");
        } else if (fail && getComputedStyle(fail).display !== "none") {
          window.Tono?.play("error");
        }
      });
      if (done) observer.observe(done, { attributes: true, attributeFilter: ["style"] });
      if (fail) observer.observe(fail, { attributes: true, attributeFilter: ["style"] });
    }
  });
</script>
```

### Custom Branded Preset in Footer Code

If you want a signature brand sound beyond the 8 built-in presets, register it after `DOMContentLoaded` (when the `defer` CDN script has executed):

```html
<script>
  document.addEventListener("DOMContentLoaded", () => {
    window.Tono?.registerPreset("studio-chime", [
      { f0: 520, f1: 780, d: 0.06, g: 0.03, t: "sine" },
      { f0: 780, f1: 1040, d: 0.08, g: 0.022, t: "triangle", w: 0.04 }
    ]);
  });
</script>
```

You can then use `data-tono="studio-chime"` directly in Webflow Custom Attributes.

---

## 4. Strict Content-Security-Policy (CSP) Configuration

When serving a Webflow site behind Cloudflare or a reverse proxy with a strict CSP header:

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' https://cdn.jsdelivr.net;
```

Why Tono stays compliant under strict CSP:
- **Zero `unsafe-eval`**: No dynamic `Function()` or string evaluation.
- **Zero `unsafe-inline` required for core attributes**: Using external `<script defer src="https://cdn.jsdelivr.net/...">` + `data-tono` / `data-tono-toggle` attributes executes no inline code at all. (If you add the optional Webflow Form `MutationObserver` snippet above, attach a CSP `nonce` or `'sha256-...'` hash or move it to a hosted `.js` file.)
- **Zero `media-src` exceptions**: Web Audio oscillators are synthesized in memory — no `data:` URIs, `blob:` URLs, or `.mp3` fetches.

---

## 5. Verification Checklist

1. Open your published site in Chrome/Safari DevTools and confirm `dist/tono.min.js` returns `200` with `0` console errors.
2. Click or press a key once (Web Audio requires a user gesture before `AudioContext` transitions from `suspended` to `running`).
3. Click `[data-tono-toggle]` and verify `aria-pressed="true"`, `data-tono-muted="true"` on `<html>`, and `localStorage.getItem("tono:muted") === "true"`.
4. Toggle OS/DevTools `prefers-reduced-motion: reduce` and confirm all `data-tono` cues stay silent.
