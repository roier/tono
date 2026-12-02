import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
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

function startStaticServer(extraRoutes = {}) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath in extraRoutes) {
        const entry = extraRoutes[urlPath];
        res.writeHead(200, { "Content-Type": entry.mime });
        res.end(entry.body);
        return;
      }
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

      // Click tono-toggle to mute, verify subscribe(), aria-pressed, data-tono-muted, localStorage, and silence
      const muteState = await cdp.evaluate(`(() => {
        const muteBtn = document.getElementById('mute-btn');
        const muteDataBtn = document.getElementById('mute-btn-data');
        const subLog = [];
        const unsub = window.Tono.subscribe((m) => subLog.push(m));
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
        unsub();
        // Further mute after unsubscribe should not append to subLog
        window.Tono.setMuted(true);
        window.Tono.setMuted(false);
        return {
          mutedSnapshot,
          subLog,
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
      assert.deepEqual(muteState.subLog, [true, false]);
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

  it("syncs @roier/tono/react useTono() and useTonoMuted() live with setMuted() and [tono-toggle]", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const cacheRoot = path.join(rootDir, "node_modules/.cache");
    fs.mkdirSync(cacheRoot, { recursive: true });
    const tmpDir = fs.mkdtempSync(path.join(cacheRoot, "tono-react-test-"));
    const entryPath = path.join(tmpDir, "entry.mjs");
    const bundlePath = path.join(tmpDir, "bundle.mjs");

    fs.writeFileSync(
      entryPath,
      `
        import React, { useEffect } from "react";
        import { createRoot } from "react-dom/client";
        import { bindDom, setMuted } from ${JSON.stringify(path.join(rootDir, "dist/index.mjs"))};
        import { useTono, useTonoMuted } from ${JSON.stringify(path.join(rootDir, "dist/react.mjs"))};

        window.__setMutedCore = setMuted;

        function App() {
          const tono = useTono();
          const muted = useTonoMuted();
          useEffect(() => bindDom(document), []);
          return React.createElement(
            "div",
            null,
            React.createElement("span", { id: "react-muted" }, String(muted)),
            React.createElement("span", { id: "react-presets" }, String(tono.presets.length)),
            React.createElement(
              "button",
              { id: "react-toggle", type: "button", onClick: () => tono.toggleMuted() },
              "Toggle React",
            ),
            React.createElement("button", { id: "dom-toggle", type: "button", "tono-toggle": "" }, "Toggle DOM"),
          );
        }

        createRoot(document.getElementById("root")).render(React.createElement(App));
      `,
      "utf8",
    );

    execFileSync(
      "bun",
      [
        "build",
        entryPath,
        "--target=browser",
        "--format=esm",
        "--outfile",
        bundlePath,
      ],
      { cwd: rootDir, stdio: "pipe" },
    );

    const reactBundle = fs.readFileSync(bundlePath, "utf8");
    const { server, url } = await startStaticServer({
      "/react-test.html": {
        mime: "text/html; charset=utf-8",
        body: `<!doctype html><html><body><div id="root"></div><script type="module" src="/react-test.mjs"></script></body></html>`,
      },
      "/react-test.mjs": {
        mime: "application/javascript; charset=utf-8",
        body: reactBundle,
      },
    });
    const cdp = await launchChromiumCdp(chromePath);
    const consoleErrors = [];
    const pageErrors = [];

    try {
      await cdp.send("Page.enable");
      await cdp.send("Runtime.enable");
      cdp.on("Runtime.exceptionThrown", (p) => {
        pageErrors.push(p.exceptionDetails?.text || "exception");
      });
      cdp.on("Runtime.consoleAPICalled", (p) => {
        if (p.type === "error") {
          consoleErrors.push(p.args.map((a) => a.value || a.description).join(" "));
        }
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url: `${url}/react-test.html` });
      await loaded;

      const reactResult = await cdp.evaluate(`(async () => {
        const tick = () => new Promise((r) => setTimeout(r, 25));
        await tick();
        const read = () => document.getElementById('react-muted').textContent;
        const initial = read();
        const presets = document.getElementById('react-presets').textContent;

        // 1. Click DOM [tono-toggle] -> useTonoMuted updates to "true"
        document.getElementById('dom-toggle').click();
        await tick();
        const afterDomToggle = read();

        // 2. Click React useTono().toggleMuted() -> updates to "false"
        document.getElementById('react-toggle').click();
        await tick();
        const afterReactToggle = read();

        // 3. Programmatic core setMuted(true) -> updates to "true"
        window.__setMutedCore(true);
        await tick();
        const afterCoreSet = read();

        return { initial, presets, afterDomToggle, afterReactToggle, afterCoreSet };
      })()`);

      assert.deepEqual(reactResult, {
        initial: "false",
        presets: "8",
        afterDomToggle: "true",
        afterReactToggle: "false",
        afterCoreSet: "true",
      });
      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
