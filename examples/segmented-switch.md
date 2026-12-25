# Segmented Switch & Accessible Tablist

An accessible segmented switch (`role="tablist"` + `role="tabpanel"`) with roving `tabindex`, `ArrowLeft` / `ArrowRight` / `Home` / `End` keyboard navigation, and subtle pitch-stepped `switch` micro-sounds using `data-tono-pitch`.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Acoustic Design Notes

- Each segment keeps the same `switch` timbre (`587 -> 740 Hz`) while stepping `data-tono-pitch` subtly (`0.94`, `1.0`, `1.06`, `1.12`) and trimming gain with `data-tono-volume="0.8"`.
- Keyboard arrow switching calls `window.Tono?.play("switch", { pitch, volume: 0.8 })` so keyboard users receive the exact same pitch-stepped tactile feedback as pointer clicks.

---

## Standalone HTML Recipe

Save as `segmented-switch.html` and serve over HTTP/HTTPS:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Tono Recipe — Segmented Switch</title>
    <script
      defer
      src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
      integrity="sha384-CowErpUbiSTyYG8FV0F6n6mJUgrQlus1IRNzKI9BFzH9G5ndCG0WdgAkSv2iI80N"
      crossorigin="anonymous"
    ></script>
    <style>
      :root {
        --bg: #f4f4f1;
        --track: #e6e5de;
        --surface: #ffffff;
        --ink: #171715;
        --muted: #5a5952;
        --line: #d6d4cb;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        padding: 2.5rem 1.25rem;
        background: var(--bg);
        color: var(--ink);
        font-family: system-ui, -apple-system, sans-serif;
      }
      .card {
        max-width: 560px;
        margin: 0 auto;
        padding: 1.5rem;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--surface);
      }
      .header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 1rem;
      }
      h1 {
        margin: 0;
        font-size: 1.125rem;
        letter-spacing: -0.01em;
      }
      .mute-btn {
        padding: 0.35rem 0.65rem;
        border: 1px solid var(--line);
        border-radius: 8px;
        background: var(--surface);
        color: var(--ink);
        font: 500 0.8125rem/1.2 inherit;
        cursor: pointer;
      }
      .mute-btn[data-tono-muted="true"] {
        background: var(--track);
        color: var(--muted);
      }
      .segmented {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 4px;
        padding: 4px;
        border-radius: 10px;
        background: var(--track);
      }
      .seg-tab {
        appearance: none;
        border: 0;
        border-radius: 7px;
        padding: 0.5rem 0.6rem;
        background: transparent;
        color: var(--muted);
        font: 600 0.875rem/1.2 inherit;
        cursor: pointer;
        transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
      }
      .seg-tab:hover {
        color: var(--ink);
      }
      .seg-tab[aria-selected="true"] {
        background: var(--surface);
        color: var(--ink);
        box-shadow: 0 1px 3px rgba(23, 23, 21, 0.12);
      }
      .seg-tab:focus-visible {
        outline: 2px solid var(--ink);
        outline-offset: -2px;
      }
      .panel {
        margin-top: 1rem;
        padding: 1rem;
        border-radius: 10px;
        background: var(--bg);
        font-size: 0.9375rem;
        line-height: 1.5;
      }
      .panel[hidden] {
        display: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .seg-tab {
          transition: none;
        }
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="header-row">
        <h1>Inspect Mode</h1>
        <button type="button" class="mute-btn" data-tono-toggle>Sound</button>
      </div>

      <div class="segmented" role="tablist" aria-label="Inspector views">
        <button
          id="tab-overview"
          type="button"
          class="seg-tab"
          role="tab"
          aria-selected="true"
          aria-controls="panel-overview"
          tabindex="0"
          data-tono="switch"
          data-tono-pitch="0.94"
          data-tono-volume="0.8"
        >
          Overview
        </button>
        <button
          id="tab-specs"
          type="button"
          class="seg-tab"
          role="tab"
          aria-selected="false"
          aria-controls="panel-specs"
          tabindex="-1"
          data-tono="switch"
          data-tono-pitch="1"
          data-tono-volume="0.8"
        >
          Specs
        </button>
        <button
          id="tab-audio"
          type="button"
          class="seg-tab"
          role="tab"
          aria-selected="false"
          aria-controls="panel-audio"
          tabindex="-1"
          data-tono="switch"
          data-tono-pitch="1.06"
          data-tono-volume="0.8"
        >
          Audio
        </button>
        <button
          id="tab-cdn"
          type="button"
          class="seg-tab"
          role="tab"
          aria-selected="false"
          aria-controls="panel-cdn"
          tabindex="-1"
          data-tono="switch"
          data-tono-pitch="1.12"
          data-tono-volume="0.8"
        >
          CDN
        </button>
      </div>

      <section
        id="panel-overview"
        class="panel"
        role="tabpanel"
        aria-labelledby="tab-overview"
      >
        Zero-asset Web Audio micro-sounds synthesized directly on user interaction.
      </section>
      <section
        id="panel-specs"
        class="panel"
        role="tabpanel"
        aria-labelledby="tab-specs"
        hidden
      >
        ~2.50 KB gzipped CDN bundle with strict TypeScript declarations.
      </section>
      <section
        id="panel-audio"
        class="panel"
        role="tabpanel"
        aria-labelledby="tab-audio"
        hidden
      >
        Three acoustic packs: editorial, mechanical, and minimal.
      </section>
      <section
        id="panel-cdn"
        class="panel"
        role="tabpanel"
        aria-labelledby="tab-cdn"
        hidden
      >
        Served via jsDelivr with sha384 Subresource Integrity verification.
      </section>
    </main>

    <script>
      const tablist = document.querySelector('[role="tablist"]');
      const tabs = [...tablist.querySelectorAll('[role="tab"]')];

      function activateTab(nextTab, playViaApi) {
        for (const tab of tabs) {
          const active = tab === nextTab;
          tab.setAttribute("aria-selected", String(active));
          tab.setAttribute("tabindex", active ? "0" : "-1");
          const panel = document.getElementById(tab.getAttribute("aria-controls"));
          if (panel) panel.hidden = !active;
        }
        if (playViaApi) {
          const pitch = Number(nextTab.getAttribute("data-tono-pitch")) || 1;
          const volume = Number(nextTab.getAttribute("data-tono-volume")) || 1;
          window.Tono?.play("switch", { pitch, volume });
        }
      }

      tablist.addEventListener("click", (ev) => {
        const tab = ev.target.closest('[role="tab"]');
        if (tab && tab.getAttribute("aria-selected") !== "true") {
          activateTab(tab, false);
        }
      });

      tablist.addEventListener("keydown", (ev) => {
        const currentIdx = tabs.indexOf(document.activeElement);
        if (currentIdx === -1) return;
        let nextIdx = -1;
        if (ev.key === "ArrowRight") nextIdx = (currentIdx + 1) % tabs.length;
        else if (ev.key === "ArrowLeft")
          nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
        else if (ev.key === "Home") nextIdx = 0;
        else if (ev.key === "End") nextIdx = tabs.length - 1;
        if (nextIdx === -1) return;
        ev.preventDefault();
        tabs[nextIdx].focus();
        activateTab(tabs[nextIdx], true);
      });
    </script>
  </body>
</html>
```
