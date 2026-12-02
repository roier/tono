import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function findChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [];
  const pwCache = path.join(process.env.HOME || "", ".cache/ms-playwright");
  if (fs.existsSync(pwCache)) {
    for (const entry of fs.readdirSync(pwCache)) {
      if (entry.startsWith("chromium")) {
        const linux64 = path.join(pwCache, entry, "chrome-linux64/chrome");
        const linux = path.join(pwCache, entry, "chrome-linux/chrome");
        if (fs.existsSync(linux64)) candidates.push(linux64);
        if (fs.existsSync(linux)) candidates.push(linux);
      }
    }
  }
  for (const bin of [
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ]) {
    if (fs.existsSync(bin)) candidates.push(bin);
  }
  return candidates[0] || null;
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const filePath =
        urlPath === "/"
          ? path.join(rootDir, "demo/index.html")
          : path.join(rootDir, urlPath.replace(/^\/+/, ""));
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath);
      const mime =
        ext === ".html"
          ? "text/html; charset=utf-8"
          : ext === ".js" || ext === ".mjs"
            ? "application/javascript; charset=utf-8"
            : "text/plain";
      res.writeHead(200, { "Content-Type": mime });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function launchChromiumCdp(chromePath) {
  const proc = spawn(
    chromePath,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--autoplay-policy=no-user-gesture-required",
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = "";
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chromium CDP: ${stderr}`));
    }, 10_000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });
    proc.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Chromium exited early (${code}): ${stderr}`));
    });
  });

  // Discover page target via HTTP endpoint
  const port = new URL(wsUrl).port;
  const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) =>
    r.json(),
  );
  const pageTarget = targets.find((t) => t.type === "page");
  assert.ok(pageTarget?.webSocketDebuggerUrl, "Expected Chromium page target");

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  });

  function send(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  function on(method, fn) {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  }

  async function evaluate(expression) {
    const res = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description || res.exceptionDetails.text,
      );
    }
    return res.result?.value;
  }

  async function close() {
    try {
      ws.close();
    } catch {}
    proc.kill("SIGKILL");
  }

  return { send, on, evaluate, close };
}

describe("Tono CDN browser integration (Chromium)", () => {
  it("loads dist/tono.min.js with 0 console errors, binds tono/data-tono & tono-toggle", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const { server, url } = await startStaticServer();
    const cdp = await launchChromiumCdp(chromePath);
    const consoleErrors = [];
    const pageErrors = [];

    try {
      await cdp.send("Page.enable");
      await cdp.send("Runtime.enable");
      await cdp.send("Log.enable");

      cdp.on("Runtime.exceptionThrown", (p) => {
        pageErrors.push(p.exceptionDetails?.text || "exception");
      });
      cdp.on("Runtime.consoleAPICalled", (p) => {
        if (p.type === "error") {
          consoleErrors.push(p.args.map((a) => a.value || a.description).join(" "));
        }
      });

      // Instrument AudioContext before scripts execute so we can assert oscillator triggers
      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__tonoCalls = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              const origStart = osc.start;
              osc.start = function () {
                window.__tonoCalls.push({ kind: 'osc-start', type: osc.type });
                return origStart.apply(this, arguments);
              };
              return osc;
            };
          }
        `,
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url });
      await loaded;

      // Verify global window.Tono loaded and toggle attributes initialized
      const initState = await cdp.evaluate(`(() => {
        const muteBtn = document.getElementById('mute-btn');
        const muteDataBtn = document.getElementById('mute-btn-data');
        return {
          hasGlobal: typeof window.Tono === 'object' && typeof window.Tono.play === 'function',
          presetsCount: window.Tono.TONO_PRESETS.length,
          ariaPressed: muteBtn.getAttribute('aria-pressed'),
          dataMuted: muteBtn.getAttribute('data-tono-muted'),
          dataToggleAria: muteDataBtn.getAttribute('aria-pressed'),
        };
      })()`);

      assert.equal(initState.hasGlobal, true);
      assert.equal(initState.presetsCount, 8);
      assert.equal(initState.ariaPressed, "false");
      assert.equal(initState.dataMuted, "false");
      assert.equal(initState.dataToggleAria, "false");

      // Click tono="stage-drop" (2 oscillators), data-tono="tap" (2 oscillators), hover tono="hover-tick" (1 osc)
      const interactionState = await cdp.evaluate(`(() => {
        window.__tonoCalls = [];
        document.getElementById('btn-stage-drop').click();
        const afterStageDrop = window.__tonoCalls.length;

        document.getElementById('btn-tap').click();
        const afterTap = window.__tonoCalls.length;

        const hoverBtn = document.getElementById('btn-hover');
        hoverBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        const afterHover = window.__tonoCalls.length;

        const multiBtn = document.getElementById('btn-multi');
        multiBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        const afterFocus = window.__tonoCalls.length;

        return { afterStageDrop, afterTap, afterHover, afterFocus };
      })()`);

      assert.equal(interactionState.afterStageDrop, 2);
      assert.equal(interactionState.afterTap, 4);
      assert.equal(interactionState.afterHover, 5);
      assert.equal(interactionState.afterFocus, 6);

      // Click tono-toggle to mute, verify aria-pressed, data-tono-muted, localStorage, and silence
      const muteState = await cdp.evaluate(`(() => {
        const muteBtn = document.getElementById('mute-btn');
        const muteDataBtn = document.getElementById('mute-btn-data');
        muteBtn.click();
        const beforeMutedClick = window.__tonoCalls.length;
        document.getElementById('btn-confirm').click();
        const afterMutedClick = window.__tonoCalls.length;

        const mutedSnapshot = {
          isMuted: window.Tono.isMuted(),
          ariaPressed: muteBtn.getAttribute('aria-pressed'),
          dataMuted: muteBtn.getAttribute('data-tono-muted'),
          syncedDataBtn: muteDataBtn.getAttribute('aria-pressed'),
          stored: localStorage.getItem('tono:muted'),
          silenced: beforeMutedClick === afterMutedClick,
        };

        // Unmute via data-tono-toggle
        muteDataBtn.click();
        return {
          mutedSnapshot,
          afterUnmuteMuted: window.Tono.isMuted(),
          afterUnmuteAria: muteBtn.getAttribute('aria-pressed'),
          afterUnmuteStored: localStorage.getItem('tono:muted'),
        };
      })()`);

      assert.deepEqual(muteState.mutedSnapshot, {
        isMuted: true,
        ariaPressed: "true",
        dataMuted: "true",
        syncedDataBtn: "true",
        stored: "true",
        silenced: true,
      });
      assert.equal(muteState.afterUnmuteMuted, false);
      assert.equal(muteState.afterUnmuteAria, "false");
      assert.equal(muteState.afterUnmuteStored, "false");

      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });
});
