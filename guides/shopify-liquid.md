# Shopify Liquid Integration Guide

Add subtle, zero-asset tactile UI micro-sounds to **Shopify Online Store 2.0** themes (Dawn, Horizon, or custom Liquid themes) with **`~2.50 KB` gzipped** JS, **0 KB** of `.mp3`/`.wav` assets, and **zero impact** on Largest Contentful Paint (LCP) or Cumulative Layout Shift (CLS).

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read the engineering story at **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## 1. Choose CDN or Self-Hosted Theme Asset

### Option A: jsDelivr CDN (1-Line Drop-In)

In `layout/theme.liquid`, just before `</head>`:

```liquid
{%- if settings.tono_enabled -%}
  <script
    defer
    data-tono-pack="{{ settings.tono_pack | default: 'editorial' }}"
    src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
  ></script>
{%- endif -%}
```

### Option B: Self-Hosted in `assets/tono.min.js` (Strict `'self'` CSP & Zero Extra DNS)

Copy `dist/tono.min.js` into your theme's `assets/tono.min.js` directory and load it directly from Shopify's CDN via `asset_url`:

```liquid
{%- if settings.tono_enabled -%}
  <script
    defer
    data-tono-pack="{{ settings.tono_pack | default: 'editorial' }}"
    src="{{ 'tono.min.js' | asset_url }}"
  ></script>
{%- endif -%}
```

---

## 2. Expose Sound Pack Settings in Theme Editor (`config/settings_schema.json`)

Add a **Tactile Sound (Tono)** group to `config/settings_schema.json` so merchants can toggle audio or switch between `editorial`, `mechanical`, and `minimal` right from the Shopify Theme Editor:

```json
{
  "name": "Tactile Sound (Tono)",
  "settings": [
    {
      "type": "checkbox",
      "id": "tono_enabled",
      "label": "Enable tactile UI micro-sounds",
      "default": true
    },
    {
      "type": "select",
      "id": "tono_pack",
      "label": "Sound pack",
      "default": "editorial",
      "options": [
        { "value": "editorial", "label": "Editorial (warm & balanced)" },
        { "value": "mechanical", "label": "Mechanical (crisp tactile click)" },
        { "value": "minimal", "label": "Minimal (ultra-soft sine)" }
      ]
    }
  ]
}
```

---

## 3. Add an Accessible Sound Toggle Snippet (`snippets/tono-sound-toggle.liquid`)

Create `snippets/tono-sound-toggle.liquid` and render it in `sections/header.liquid` or `sections/footer.liquid`:

```liquid
{%- if settings.tono_enabled -%}
  <button
    type="button"
    class="tono-toggle header__icon focus-inset"
    data-tono-toggle
    aria-label="{{ 'accessibility.toggle_sound' | t | default: 'Toggle UI sound' }}"
  >
    <span class="tono-toggle__on" aria-hidden="true">Sound On</span>
    <span class="tono-toggle__off" aria-hidden="true">Sound Off</span>
  </button>

  <style>
    .tono-toggle .tono-toggle__off {
      display: none;
    }
    .tono-toggle[data-tono-muted="true"] .tono-toggle__on {
      display: none;
    }
    .tono-toggle[data-tono-muted="true"] .tono-toggle__off {
      display: inline;
    }
  </style>
{%- endif -%}
```

Tono automatically sets `aria-pressed="true" | "false"` and `data-tono-muted="true" | "false"` on `[data-tono-toggle]` and `<html>`, persists state in `localStorage` (`tono:muted`), and plays `"switch"` when unmuting.

---

## 4. Annotate High-Value Storefront Touchpoints

Because Tono delegates events on `document`, Shopify AJAX section rendering (cart drawer updates, predictive search results, collection filters) works automatically without re-binding listeners:

### Header Navigation & Predictive Search

```liquid
<a
  href="{{ link.url }}"
  class="header__menu-item list-menu__item link link--text focus-inset"
  data-tono="hover-tick"
>
  {{ link.title | escape }}
</a>

<input
  id="Search-In-Modal"
  type="search"
  name="q"
  data-tono="focus:switch"
/>
```

### Product Variant Pills & Swatches

```liquid
<label
  for="{{ section.id }}-{{ option.position }}-{{ forloop.index0 }}"
  data-tono="switch"
  data-tono-volume="0.7"
>
  {{ value }}
</label>
```

### Add to Cart & Cart Drawer Triggers

```liquid
<button
  type="submit"
  name="add"
  class="product-form__submit button button--full-width button--primary"
  data-tono="stage-drop"
>
  {{ 'products.product.add_to_cart' | t }}
</button>

<a
  href="{{ routes.cart_url }}"
  id="cart-icon-bubble"
  data-tono="zoom-in"
>
  ...
</a>

<button
  type="button"
  class="drawer__close"
  data-tono="zoom-out"
>
  ...
</button>
```

### Async Cart Add Confirmation / Error Feedback

Inside your product-form or cart JS handler, trigger `confirm` on a successful `/cart/add.js` response and `error` if stock/validation fails:

```js
if (response.ok) {
  window.Tono?.play("confirm");
} else {
  window.Tono?.play("error");
}
```

---

## 5. Strict Content-Security-Policy (CSP) & Core Web Vitals

### Strict CSP Compatibility

- **Self-hosted (`{{ 'tono.min.js' | asset_url }}`)**: Runs completely under `script-src 'self'` (plus Shopify's CDN asset host) — **zero** `unsafe-inline` or `unsafe-eval`.
- **jsDelivr CDN**: Add `https://cdn.jsdelivr.net` to `script-src` (if your reverse proxy / Cloudflare Worker overrides headers).
- **Zero `media-src` needed**: No `.mp3`, `.ogg`, or `.wav` files are fetched or decoded.

### Core Web Vitals (CWV) Impact

- **LCP (`0 ms` impact)**: Loaded with `defer`, `~2.50 KB` gzipped, zero render-blocking CSS or fonts.
- **INP (`< 1 ms`)**: Web Audio oscillator scheduling happens asynchronously on the audio thread; `hover-tick` is throttled (`65 ms` default) and suppressed on touch taps (`ignoreTouchHover: true`).
- **CLS (`0`)**: Injects zero layout elements; `[data-tono-toggle]` only toggles `aria-pressed` and `data-tono-muted` attributes.
