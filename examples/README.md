# Tono Interactive HTML Recipes

Standalone, copy-paste HTML, CSS, and minimal vanilla JS recipes built with **[@roier/tono](https://github.com/roier/tono)** (`~2.50 KB` gzipped CDN bundle, **0 KB** external audio files).

> Audition every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read the engineering story at **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Recipes

| Recipe | Patterns Covered | Key Presets & Attributes |
| :--- | :--- | :--- |
| **[Tactile Navigation Bar](./navbar.md)** | Sticky header, link hover/focus cues, expandable menu (`aria-expanded`), primary CTA, persistent mute toggle | `hover-tick`, `switch`, `zoom-in`, `zoom-out`, `stage-drop`, `data-tono-toggle` |
| **[Segmented Switch & Tablist](./segmented-switch.md)** | WAI-ARIA `tablist` / `tabpanel`, roving `tabindex`, `ArrowLeft`/`ArrowRight` navigation, stepped pitch progression | `switch`, `data-tono-pitch`, `data-tono-volume` |
| **[Form Validation Feedback](./form-validation.md)** | Constraint validation (`novalidate` + `checkValidity()`), `aria-live="polite"` status region, async submit, quiet typing | `confirm`, `error`, `tap`, `window.Tono?.play()` |
| **[Accessible Modal Triggers](./accessible-modal.md)** | Native `<dialog>` (`showModal()`), `Escape` (`cancel`) + backdrop close, action confirm, safe focus restoration | `zoom-in`, `zoom-out`, `confirm`, `window.Tono?.play()` |

---

## Shared CDN Drop-In

Every recipe below loads the pinned `v1.4.1` bundle with Subresource Integrity (`sha384` from [`dist/sri.json`](../dist/sri.json)):

```html
<script
  defer
  src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
  integrity="sha384-CowErpUbiSTyYG8FV0F6n6mJUgrQlus1IRNzKI9BFzH9G5ndCG0WdgAkSv2iI80N"
  crossorigin="anonymous"
></script>
```

All recipes respect:
- **`prefers-reduced-motion: reduce`** (silenced automatically at runtime and CSS transitions disabled).
- **Touch / coarse-pointer restraint** (`hover` presets are suppressed automatically on touch taps).
- **Stationary hitboxes** (hover styling uses color, border, shadow, and inner underline wipes without shifting bounding boxes).
