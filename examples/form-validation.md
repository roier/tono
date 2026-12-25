# Form Validation Feedback (`confirm` / `error`)

Accessible HTML form validation using Tono's `confirm` (C-major triad shimmer) and `error` (muted double downward bump) presets for explicit submit outcomes while keeping typing completely silent.

> Try every preset live at **[lab.roier.systems/tono](https://lab.roier.systems/tono)** or read **[blog.roier.systems/tono-tactile-web-audio-ui-kit](https://blog.roier.systems/tono-tactile-web-audio-ui-kit)**.

---

## UX Guidelines for Form Audio

- **Never play sounds on every keystroke**: Typing should remain silent so screen readers and fast typists aren't distracted.
- **Play `error` on blocked submission**: Trigger `window.Tono?.play("error")` when `form.checkValidity()` fails or an async endpoint rejects, then move focus to the first invalid control.
- **Play `confirm` on completed submission**: Trigger `window.Tono?.play("confirm")` alongside an `aria-live="polite"` status message when the form succeeds.
- **Soften secondary actions**: Use `data-tono="tap"` with `data-tono-volume="0.6"` on reset/clear buttons.

---

## Standalone HTML Recipe

Save as `form-validation.html` and serve over HTTP/HTTPS:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Tono Recipe — Form Validation Feedback</title>
    <script
      defer
      src="https://cdn.jsdelivr.net/gh/roier/tono@1.4.1/dist/tono.min.js"
      integrity="sha384-CowErpUbiSTyYG8FV0F6n6mJUgrQlus1IRNzKI9BFzH9G5ndCG0WdgAkSv2iI80N"
      crossorigin="anonymous"
    ></script>
    <style>
      :root {
        --bg: #f6f6f3;
        --surface: #ffffff;
        --ink: #161614;
        --muted: #5c5b53;
        --line: #d6d4cb;
        --ok-bg: #edf7f0;
        --ok-ink: #15572c;
        --err-bg: #fdf1ef;
        --err-ink: #9f2514;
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
        max-width: 440px;
        margin: 0 auto;
        padding: 1.5rem;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--surface);
      }
      .top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1.25rem;
      }
      h1 {
        margin: 0;
        font-size: 1.2rem;
      }
      .field {
        margin-bottom: 1rem;
      }
      label {
        display: block;
        margin-bottom: 0.35rem;
        font-size: 0.875rem;
        font-weight: 600;
      }
      input {
        width: 100%;
        padding: 0.6rem 0.75rem;
        border: 1px solid var(--line);
        border-radius: 8px;
        font: inherit;
        color: var(--ink);
        background: var(--surface);
      }
      input[aria-invalid="true"] {
        border-color: var(--err-ink);
        background: var(--err-bg);
      }
      .field-error {
        margin: 0.35rem 0 0;
        font-size: 0.8125rem;
        color: var(--err-ink);
      }
      .field-error[hidden] {
        display: none;
      }
      .actions {
        display: flex;
        gap: 0.5rem;
        margin-top: 1.25rem;
      }
      .btn-primary,
      .btn-secondary,
      .mute-btn {
        padding: 0.55rem 0.95rem;
        border-radius: 8px;
        font: 600 0.875rem/1.2 inherit;
        cursor: pointer;
      }
      .btn-primary {
        border: 1px solid var(--ink);
        background: var(--ink);
        color: var(--surface);
      }
      .btn-secondary,
      .mute-btn {
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--ink);
      }
      .status {
        margin-top: 1rem;
        padding: 0.75rem 0.9rem;
        border-radius: 8px;
        font-size: 0.875rem;
        font-weight: 500;
      }
      .status[hidden] {
        display: none;
      }
      .status[data-state="ok"] {
        background: var(--ok-bg);
        color: var(--ok-ink);
      }
      .status[data-state="err"] {
        background: var(--err-bg);
        color: var(--err-ink);
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="top">
        <h1>Release Notification</h1>
        <button type="button" class="mute-btn" data-tono-toggle>Sound</button>
      </div>

      <form id="release-form" novalidate>
        <div class="field">
          <label for="email-input">Work Email</label>
          <input
            id="email-input"
            name="email"
            type="email"
            required
            autocomplete="email"
            placeholder="you@studio.com"
            aria-describedby="email-err"
          />
          <p id="email-err" class="field-error" hidden>
            Enter a valid email address.
          </p>
        </div>

        <div class="field">
          <label for="project-input">Project Name</label>
          <input
            id="project-input"
            name="project"
            type="text"
            required
            minlength="2"
            placeholder="Roier Lab"
            aria-describedby="project-err"
          />
          <p id="project-err" class="field-error" hidden>
            Project name must be at least 2 characters.
          </p>
        </div>

        <div class="actions">
          <button type="submit" class="btn-primary">Subscribe</button>
          <button
            type="reset"
            class="btn-secondary"
            data-tono="tap"
            data-tono-volume="0.6"
          >
            Reset
          </button>
        </div>

        <div id="form-status" class="status" role="status" aria-live="polite" hidden></div>
      </form>
    </main>

    <script>
      const form = document.getElementById("release-form");
      const statusBox = document.getElementById("form-status");
      const fields = [
        {
          input: document.getElementById("email-input"),
          err: document.getElementById("email-err"),
        },
        {
          input: document.getElementById("project-input"),
          err: document.getElementById("project-err"),
        },
      ];

      function clearFieldState() {
        for (const { input, err } of fields) {
          input.removeAttribute("aria-invalid");
          err.hidden = true;
        }
        statusBox.hidden = true;
        statusBox.removeAttribute("data-state");
      }

      form.addEventListener("reset", () => {
        clearFieldState();
      });

      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        let firstInvalid = null;

        for (const { input, err } of fields) {
          const valid = input.checkValidity();
          input.setAttribute("aria-invalid", String(!valid));
          err.hidden = valid;
          if (!valid && !firstInvalid) firstInvalid = input;
        }

        if (firstInvalid) {
          statusBox.hidden = false;
          statusBox.setAttribute("data-state", "err");
          statusBox.textContent = "Please fix the highlighted fields.";
          window.Tono?.play("error");
          firstInvalid.focus();
          return;
        }

        statusBox.hidden = false;
        statusBox.setAttribute("data-state", "ok");
        statusBox.textContent = "Subscribed to release updates.";
        window.Tono?.play("confirm");
      });
    </script>
  </body>
</html>
```
