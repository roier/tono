# Tactile Navigation Bar

A responsive, keyboard-accessible header navigation bar with subtle hover/focus micro-sounds, an expandable menu disclosure that swaps `zoom-in` / `zoom-out` based on `aria-expanded`, a tactile primary CTA (`stage-drop`), and a persistent `[data-tono-toggle]` mute switch.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Why These Presets Work Together

- **Nav links (`hover:hover-tick focus:switch`)**: Pointers get a 28ms crisp tick (automatically throttled and suppressed on touch taps); keyboard Tab users get a gentle upward `switch` cue on focus.
- **Submenu trigger (`zoom-in` -> `zoom-out`)**: Updating `data-tono` when `aria-expanded` flips gives opening and closing distinct acoustic polarity.
- **Primary CTA (`hover:hover-tick click:stage-drop`)**: Reserves the richer dual-oscillator landing cue for the primary action.
- **Mute toggle (`data-tono-toggle`)**: Persists to `localStorage` (`tono:muted`) and syncs `aria-pressed` + `data-tono-muted` automatically with zero JS.

---

## Standalone HTML Recipe

Save as `navbar.html` and serve over HTTP/HTTPS:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Tono Recipe — Tactile Navigation Bar</title>
    <script
      defer
      src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
      integrity="sha384-CowErpUbiSTyYG8FV0F6n6mJUgrQlus1IRNzKI9BFzH9G5ndCG0WdgAkSv2iI80N"
      crossorigin="anonymous"
    ></script>
    <style>
      :root {
        --bg: #f6f5f0;
        --surface: #ffffff;
        --ink: #161614;
        --muted: #5e5d56;
        --line: #dfddd2;
        --accent: #d9481f;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        background: var(--bg);
        color: var(--ink);
        font-family: system-ui, -apple-system, sans-serif;
        line-height: 1.5;
      }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 10;
        background: var(--surface);
        border-bottom: 1px solid var(--line);
      }
      .topbar__inner {
        max-width: 960px;
        margin: 0 auto;
        padding: 0.75rem 1.25rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }
      .brand {
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--ink);
        text-decoration: none;
        padding: 0.35rem 0.5rem;
        border-radius: 6px;
      }
      .nav-list {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .nav-link,
      .nav-disclosure {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.45rem 0.75rem;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: var(--muted);
        font: 500 0.9375rem/1.2 inherit;
        text-decoration: none;
        cursor: pointer;
        transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease;
      }
      .nav-link::after {
        content: "";
        position: absolute;
        left: 0.75rem;
        right: 0.75rem;
        bottom: 0.22rem;
        height: 1.5px;
        background: var(--accent);
        transform: scaleX(0);
        transform-origin: left;
        transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nav-link:hover,
      .nav-link:focus-visible,
      .nav-disclosure:hover,
      .nav-disclosure:focus-visible {
        color: var(--ink);
        background: var(--bg);
      }
      .nav-link:hover::after,
      .nav-link:focus-visible::after {
        transform: scaleX(1);
      }
      .nav-actions {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .sound-toggle {
        padding: 0.45rem 0.75rem;
        border: 1px solid var(--line);
        border-radius: 8px;
        background: var(--surface);
        color: var(--ink);
        font: 500 0.875rem/1.2 inherit;
        cursor: pointer;
        transition: background-color 140ms ease, border-color 140ms ease;
      }
      .sound-toggle:hover {
        border-color: var(--ink);
      }
      .sound-toggle[data-tono-muted="true"] {
        background: var(--bg);
        color: var(--muted);
      }
      .sound-toggle .label-off {
        display: none;
      }
      .sound-toggle[data-tono-muted="true"] .label-on {
        display: none;
      }
      .sound-toggle[data-tono-muted="true"] .label-off {
        display: inline;
      }
      .cta {
        display: inline-flex;
        align-items: center;
        padding: 0.5rem 0.95rem;
        border-radius: 8px;
        background: var(--ink);
        color: var(--surface);
        font: 600 0.875rem/1.2 inherit;
        text-decoration: none;
        transition: background-color 140ms ease;
      }
      .cta:hover {
        background: var(--accent);
      }
      .menu-wrap {
        position: relative;
      }
      .menu-panel {
        position: absolute;
        top: calc(100% + 0.5rem);
        left: 0;
        min-width: 220px;
        padding: 0.4rem;
        border: 1px solid var(--line);
        border-radius: 10px;
        background: var(--surface);
        box-shadow: 0 12px 28px rgba(22, 22, 20, 0.08);
      }
      .menu-panel[hidden] {
        display: none;
      }
      .menu-item {
        display: block;
        padding: 0.5rem 0.7rem;
        border-radius: 6px;
        color: var(--ink);
        font-size: 0.875rem;
        text-decoration: none;
      }
      .menu-item:hover,
      .menu-item:focus-visible {
        background: var(--bg);
      }
      @media (prefers-reduced-motion: reduce) {
        .nav-link,
        .nav-link::after,
        .nav-disclosure,
        .sound-toggle,
        .cta {
          transition: none;
        }
      }
    </style>
  </head>
  <body>
    <header class="topbar">
      <div class="topbar__inner">
        <a class="brand" href="#top" data-tono="hover:hover-tick click:tap">
          Roier Lab
        </a>

        <nav aria-label="Primary">
          <ul class="nav-list">
            <li>
              <a
                class="nav-link"
                href="#work"
                data-tono="hover:hover-tick focus:switch"
                data-tono-volume="0.7"
              >
                Work
              </a>
            </li>
            <li class="menu-wrap">
              <button
                id="tools-btn"
                type="button"
                class="nav-disclosure"
                aria-expanded="false"
                aria-controls="tools-menu"
                data-tono="zoom-in"
              >
                Tools
              </button>
              <div id="tools-menu" class="menu-panel" hidden>
                <a
                  class="menu-item"
                  href="#tono"
                  data-tono="hover:hover-tick click:tap"
                >
                  Tono — Web Audio UI Kit
                </a>
                <a
                  class="menu-item"
                  href="#faro"
                  data-tono="hover:hover-tick click:tap"
                >
                  Faro — Beacon Optimizer
                </a>
                <a
                  class="menu-item"
                  href="#tipo"
                  data-tono="hover:hover-tick click:tap"
                >
                  Tipo — Zero-CLS Fonts
                </a>
              </div>
            </li>
            <li>
              <a
                class="nav-link"
                href="#notes"
                data-tono="hover:hover-tick focus:switch"
                data-tono-volume="0.7"
              >
                Notes
              </a>
            </li>
          </ul>
        </nav>

        <div class="nav-actions">
          <button
            type="button"
            class="sound-toggle"
            data-tono-toggle
            aria-label="Toggle UI sound"
          >
            <span class="label-on">Sound: On</span>
            <span class="label-off">Sound: Off</span>
          </button>
          <a
            class="cta"
            href="#start"
            data-tono="hover:hover-tick click:stage-drop"
          >
            Get Started
          </a>
        </div>
      </div>
    </header>

    <script>
      const toolsBtn = document.getElementById("tools-btn");
      const toolsMenu = document.getElementById("tools-menu");

      function setMenuOpen(open) {
        toolsBtn.setAttribute("aria-expanded", String(open));
        toolsBtn.setAttribute("data-tono", open ? "zoom-out" : "zoom-in");
        toolsMenu.hidden = !open;
      }

      toolsBtn.addEventListener("click", () => {
        const nextOpen = toolsBtn.getAttribute("aria-expanded") !== "true";
        setMenuOpen(nextOpen);
      });

      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && !toolsMenu.hidden) {
          setMenuOpen(false);
          window.Tono?.play("zoom-out");
          toolsBtn.focus();
        }
      });

      document.addEventListener("click", (ev) => {
        if (!toolsMenu.hidden && !ev.target.closest(".menu-wrap")) {
          setMenuOpen(false);
        }
      });
    </script>
  </body>
</html>
```
