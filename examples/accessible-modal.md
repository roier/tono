# Accessible Modal Triggers (`<dialog>`)

An accessible modal dialog built on native HTML `<dialog>` (`showModal()` / `.close()`) pairing `zoom-in` for opening, `zoom-out` for closing (via button, backdrop click, or `Escape` key), and `confirm` for completing the modal action.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## Accessibility & Audio Choreography

- **Native `<dialog>.showModal()`**: Provides top-layer stacking, background `inert` behavior, built-in `Escape` dismissal, and automatic focus restoration to the trigger button when closed.
- **No spurious focus sound on restore**: Avoid placing `focus:switch` on the modal opener button—otherwise closing the dialog restores focus to the opener and plays an unintended `switch` sound right after `zoom-out`.
- **Single close cue on `Escape` and backdrop**: Listen to the `<dialog>` `cancel` event (fired on `Escape`) and backdrop `click` (`ev.target === dialog`) to play `zoom-out` cleanly once, while close buttons use `data-tono="zoom-out"` declaratively.

---

## Standalone HTML Recipe

Save as `accessible-modal.html` and serve over HTTP/HTTPS:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Tono Recipe — Accessible Modal Trigger</title>
    <script
      defer
      src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
      integrity="sha384-CowErpUbiSTyYG8FV0F6n6mJUgrQlus1IRNzKI9BFzH9G5ndCG0WdgAkSv2iI80N"
      crossorigin="anonymous"
    ></script>
    <style>
      :root {
        --bg: #f5f4ef;
        --surface: #ffffff;
        --ink: #171715;
        --muted: #5a5951;
        --line: #d8d6cc;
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
      .shell {
        max-width: 520px;
        margin: 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 1.25rem;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--surface);
      }
      button {
        padding: 0.55rem 0.95rem;
        border-radius: 8px;
        font: 600 0.875rem/1.2 inherit;
        cursor: pointer;
      }
      .btn-open,
      .btn-confirm {
        border: 1px solid var(--ink);
        background: var(--ink);
        color: var(--surface);
      }
      .btn-ghost {
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--ink);
      }
      dialog {
        width: min(440px, calc(100vw - 2rem));
        padding: 0;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--surface);
        color: var(--ink);
        box-shadow: 0 20px 50px rgba(23, 23, 21, 0.2);
      }
      dialog::backdrop {
        background: rgba(23, 23, 21, 0.42);
      }
      .dialog-inner {
        padding: 1.35rem;
      }
      .dialog-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }
      .dialog-head h2 {
        margin: 0;
        font-size: 1.1rem;
      }
      .dialog-copy {
        margin: 0.75rem 0 1.25rem;
        color: var(--muted);
        font-size: 0.9375rem;
        line-height: 1.5;
      }
      .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <button
        id="open-modal-btn"
        type="button"
        class="btn-open"
        data-tono="hover:hover-tick click:zoom-in"
      >
        Publish Snapshot
      </button>
      <button type="button" class="btn-ghost" data-tono-toggle>Sound</button>
    </main>

    <dialog id="publish-dialog" aria-labelledby="publish-title">
      <div class="dialog-inner">
        <div class="dialog-head">
          <h2 id="publish-title">Publish production snapshot?</h2>
          <button
            id="close-x-btn"
            type="button"
            class="btn-ghost"
            aria-label="Close dialog"
            data-tono="zoom-out"
          >
            &times;
          </button>
        </div>

        <p class="dialog-copy">
          This tags the verified build and updates the CDN edge cache across all
          active storefronts.
        </p>

        <div class="dialog-actions">
          <button
            id="cancel-btn"
            type="button"
            class="btn-ghost"
            data-tono="zoom-out"
          >
            Cancel
          </button>
          <button
            id="confirm-btn"
            type="button"
            class="btn-confirm"
            data-tono="confirm"
          >
            Confirm Publish
          </button>
        </div>
      </div>
    </dialog>

    <script>
      const dialog = document.getElementById("publish-dialog");
      const openBtn = document.getElementById("open-modal-btn");
      const closeXBtn = document.getElementById("close-x-btn");
      const cancelBtn = document.getElementById("cancel-btn");
      const confirmBtn = document.getElementById("confirm-btn");

      openBtn.addEventListener("click", () => {
        dialog.showModal();
      });

      closeXBtn.addEventListener("click", () => dialog.close("dismiss"));
      cancelBtn.addEventListener("click", () => dialog.close("cancel"));
      confirmBtn.addEventListener("click", () => dialog.close("confirm"));

      dialog.addEventListener("cancel", () => {
        window.Tono?.play("zoom-out");
      });

      dialog.addEventListener("click", (ev) => {
        if (ev.target === dialog) {
          window.Tono?.play("zoom-out");
          dialog.close("backdrop");
        }
      });
    </script>
  </body>
</html>
```
