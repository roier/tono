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

  it("handles keyboard Tab/Shift+Tab focus triggers, dynamic prefers-reduced-motion, and multi-toggle sync", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const a11yHtml = `<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <script defer src="/dist/tono.min.js"></script>
        </head>
        <body>
          <button id="focus-a" type="button" tono="focus:switch click:confirm">First</button>
          <button id="focus-b" type="button" data-tono="focus:tap">Second</button>
          <button id="focus-plain" type="button">Plain</button>
          <button id="toggle-1" type="button" tono-toggle>Mute 1</button>
          <button id="toggle-2" type="button" data-tono-toggle>Mute 2</button>
          <button id="toggle-3" type="button" tono-toggle>Mute 3</button>
        </body>
      </html>`;

    const { server, url } = await startStaticServer({
      "/a11y.html": { mime: "text/html; charset=utf-8", body: a11yHtml },
    });
    const cdp = await launchChromiumCdp(chromePath);
    const consoleErrors = [];
    const pageErrors = [];

    const pressTab = async (shift = false) => {
      const modifiers = shift ? 8 : 0;
      await cdp.send("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
        nativeVirtualKeyCode: 9,
        modifiers,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
        nativeVirtualKeyCode: 9,
        modifiers,
      });
    };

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

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__tonoOscs = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              const origStart = osc.start;
              osc.start = function () {
                window.__tonoOscs.push({ type: osc.type });
                return origStart.apply(this, arguments);
              };
              return osc;
            };
          }
        `,
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url: `${url}/a11y.html` });
      await loaded;

      // 1. Real Tab / Shift+Tab navigation triggers focus presets
      await pressTab(false); // focuses #focus-a -> switch (1 osc)
      const step1 = await cdp.evaluate(
        `({ active: document.activeElement?.id, count: window.__tonoOscs.length })`,
      );
      assert.deepEqual(step1, { active: "focus-a", count: 1 });

      await pressTab(false); // focuses #focus-b -> tap (2 oscs)
      const step2 = await cdp.evaluate(
        `({ active: document.activeElement?.id, count: window.__tonoOscs.length })`,
      );
      assert.deepEqual(step2, { active: "focus-b", count: 3 });

      await pressTab(false); // focuses #focus-plain -> no tono (0 new oscs)
      const step3 = await cdp.evaluate(
        `({ active: document.activeElement?.id, count: window.__tonoOscs.length })`,
      );
      assert.deepEqual(step3, { active: "focus-plain", count: 3 });

      await pressTab(true); // Shift+Tab back to #focus-b -> tap (2 oscs)
      const step4 = await cdp.evaluate(
        `({ active: document.activeElement?.id, count: window.__tonoOscs.length })`,
      );
      assert.deepEqual(step4, { active: "focus-b", count: 5 });

      await pressTab(true); // Shift+Tab back to #focus-a -> switch (1 osc)
      const step5 = await cdp.evaluate(
        `({ active: document.activeElement?.id, count: window.__tonoOscs.length })`,
      );
      assert.deepEqual(step5, { active: "focus-a", count: 6 });

      // 2. Dynamic prefers-reduced-motion: reduce emulation silences & restores live
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }],
      });
      const reducedResult = await cdp.evaluate(`(() => {
        const before = window.__tonoOscs.length;
        const matchesReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.getElementById('focus-a').click();
        const afterClick = window.__tonoOscs.length;
        const forcedOk = window.Tono.play('confirm', { force: true });
        const afterForced = window.__tonoOscs.length;
        return { matchesReduce, silenced: before === afterClick, forcedOk, forcedAdded: afterForced - afterClick };
      })()`);
      assert.deepEqual(reducedResult, {
        matchesReduce: true,
        silenced: true,
        forcedOk: true,
        forcedAdded: 3,
      });

      // Restore prefers-reduced-motion: no-preference -> audio resumes immediately
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
      });
      const restoredResult = await cdp.evaluate(`(() => {
        const before = window.__tonoOscs.length;
        document.getElementById('focus-a').click();
        return {
          matchesReduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
          added: window.__tonoOscs.length - before,
        };
      })()`);
      assert.deepEqual(restoredResult, { matchesReduce: false, added: 3 });

      // 3. Multi-[tono-toggle] sync across 3 buttons + <html> simultaneously
      const syncResult = await cdp.evaluate(`(() => {
        const ids = ['toggle-1', 'toggle-2', 'toggle-3'];
        const snap = () => ({
          html: document.documentElement.getAttribute('data-tono-muted'),
          aria: ids.map((id) => document.getElementById(id).getAttribute('aria-pressed')),
          data: ids.map((id) => document.getElementById(id).getAttribute('data-tono-muted')),
        });
        const initial = snap();
        document.getElementById('toggle-1').click();
        const afterMute1 = snap();
        document.getElementById('toggle-3').click();
        const afterUnmute3 = snap();
        document.getElementById('toggle-2').click();
        const afterMute2 = snap();
        return { initial, afterMute1, afterUnmute3, afterMute2 };
      })()`);

      assert.deepEqual(syncResult.initial, {
        html: "false",
        aria: ["false", "false", "false"],
        data: ["false", "false", "false"],
      });
      assert.deepEqual(syncResult.afterMute1, {
        html: "true",
        aria: ["true", "true", "true"],
        data: ["true", "true", "true"],
      });
      assert.deepEqual(syncResult.afterUnmute3, {
        html: "false",
        aria: ["false", "false", "false"],
        data: ["false", "false", "false"],
      });
      assert.deepEqual(syncResult.afterMute2, {
        html: "true",
        aria: ["true", "true", "true"],
        data: ["true", "true", "true"],
      });

      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });

  it("supports <script data-tono-pack='mechanical'> and window.Tono.registerPreset() in Chromium", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const packHtml = `<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <script defer data-tono-pack="mechanical" src="/dist/tono.min.js"></script>
        </head>
        <body>
          <button id="btn-switch" type="button" tono="switch">Switch</button>
          <button id="btn-custom" type="button" tono="brand-pop">Custom</button>
        </body>
      </html>`;

    const { server, url } = await startStaticServer({
      "/pack.html": { mime: "text/html; charset=utf-8", body: packHtml },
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

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__packOscs = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              const origStart = osc.start;
              const origSet = osc.frequency.setValueAtTime.bind(osc.frequency);
              let f0 = 0;
              osc.frequency.setValueAtTime = function (v, t) {
                f0 = v;
                return origSet(v, t);
              };
              osc.start = function () {
                window.__packOscs.push({ type: osc.type, f0 });
                return origStart.apply(this, arguments);
              };
              return osc;
            };
          }
        `,
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url: `${url}/pack.html` });
      await loaded;

      const result = await cdp.evaluate(`(() => {
        document.getElementById('btn-switch').click();
        const switchOsc = window.__packOscs[0];

        window.Tono.registerPreset('brand-pop', [
          { f0: 400, f1: 600, d: 0.05, g: 0.03 },
        ]);
        document.getElementById('btn-custom').click();
        const customOsc = window.__packOscs[1];

        return { switchOsc, customOsc, total: window.__packOscs.length };
      })()`);

      assert.equal(result.total, 2);
      // Mechanical pack overrides switch to triangle & 1.25x pitch (587 * 1.25 = 733.75 Hz)
      assert.equal(result.switchOsc.type, "triangle");
      assert.equal(result.switchOsc.f0, 587 * 1.25);
      // Custom preset also inherits mechanical pack profile
      assert.equal(result.customOsc.type, "triangle");
      assert.equal(result.customOsc.f0, 400 * 1.25);

      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });

  it("runs @roier/tono/vue and @roier/tono/svelte ESM subpaths natively in Chromium", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const adaptersHtml = `<!doctype html>
      <html lang="en">
        <head><meta charset="utf-8" /></head>
        <body>
          <button id="vue-btn" type="button">Vue Button</button>
          <button id="svelte-btn" type="button">Svelte Button</button>
          <span id="svelte-muted"></span>
          <script type="module">
            import { vTono, tonoPlugin } from "/dist/vue.mjs";
            import { tono, tonoMuted } from "/dist/svelte.mjs";
            import { setMuted, registerPreset } from "/dist/index.mjs";

            registerPreset("brand-ping", [{ f0: 660, f1: 880, d: 0.04, g: 0.02 }]);

            const vueBtn = document.getElementById("vue-btn");
            const svelteBtn = document.getElementById("svelte-btn");
            const mutedEl = document.getElementById("svelte-muted");

            const unsubMuted = tonoMuted.subscribe((m) => {
              mutedEl.textContent = String(m);
            });

            vTono.mounted(vueBtn, { value: "hover:hover-tick click:brand-ping" });
            const svelteHandle = tono(svelteBtn, { click: "switch", focus: "tap" });

            window.__adapterControls = {
              vTono,
              tonoPlugin,
              svelteHandle,
              tonoMuted,
              setMuted,
              unsubMuted,
              vueBtn,
              svelteBtn,
            };
          </script>
        </body>
      </html>`;

    const { server, url } = await startStaticServer({
      "/adapters.html": { mime: "text/html; charset=utf-8", body: adaptersHtml },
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

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__adapterOscs = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              const origStart = osc.start;
              osc.start = function () {
                window.__adapterOscs.push({ type: osc.type });
                return origStart.apply(this, arguments);
              };
              return osc;
            };
          }
        `,
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url: `${url}/adapters.html` });
      await loaded;

      const res = await cdp.evaluate(`(async () => {
        const tick = () => new Promise((r) => setTimeout(r, 25));
        await tick();
        const c = window.__adapterControls;

        // Vue custom preset click + mouse hover
        c.vueBtn.click();
        const afterVueClick = window.__adapterOscs.length;
        c.vueBtn.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        const afterVueHover = window.__adapterOscs.length;
        // Touch hover suppressed
        c.vueBtn.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
        const afterTouchHover = window.__adapterOscs.length;

        // Vue updated + unmounted
        c.vTono.updated(c.vueBtn, { value: 'confirm' });
        c.vueBtn.click();
        const afterVueUpdated = window.__adapterOscs.length;
        c.vTono.unmounted(c.vueBtn);
        c.vueBtn.click();
        const afterVueUnmounted = window.__adapterOscs.length;

        // Svelte click + focusin + update + destroy
        c.svelteBtn.click();
        const afterSvelteClick = window.__adapterOscs.length;
        c.svelteBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        const afterSvelteFocus = window.__adapterOscs.length;
        c.svelteHandle.update('confirm');
        c.svelteBtn.click();
        const afterSvelteUpdate = window.__adapterOscs.length;
        c.svelteHandle.destroy();
        c.svelteBtn.click();
        const afterSvelteDestroy = window.__adapterOscs.length;

        // Svelte tonoMuted store sync
        const initialMuted = document.getElementById('svelte-muted').textContent;
        c.tonoMuted.toggleMuted();
        const afterToggle = document.getElementById('svelte-muted').textContent;
        c.setMuted(false);
        const afterCoreUnmute = document.getElementById('svelte-muted').textContent;
        c.unsubMuted();

        return {
          afterVueClick,
          afterVueHover,
          afterTouchHover,
          afterVueUpdated,
          afterVueUnmounted,
          afterSvelteClick,
          afterSvelteFocus,
          afterSvelteUpdate,
          afterSvelteDestroy,
          initialMuted,
          afterToggle,
          afterCoreUnmute,
        };
      })()`);

      assert.deepEqual(res, {
        afterVueClick: 1,
        afterVueHover: 2,
        afterTouchHover: 2,
        afterVueUpdated: 5,
        afterVueUnmounted: 5,
        afterSvelteClick: 6,
        afterSvelteFocus: 8,
        afterSvelteUpdate: 11,
        afterSvelteDestroy: 11,
        initialMuted: "false",
        afterToggle: "true",
        afterCoreUnmute: "false",
      });
      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });

  it("applies data-tono-volume and data-tono-pitch attribute modifiers in Chromium", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const modHtml = `<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <script defer src="/dist/tono.min.js"></script>
        </head>
        <body>
          <button id="btn-scaled" type="button" data-tono="switch" data-tono-volume="0.6" data-tono-pitch="1.1">Scaled</button>
          <button id="btn-invalid" type="button" tono="switch" tono-volume="9" tono-pitch="0">Invalid</button>
          <button id="btn-silent" type="button" data-tono="switch" data-tono-volume="0">Silent</button>
        </body>
      </html>`;

    const { server, url } = await startStaticServer({
      "/modifiers.html": { mime: "text/html; charset=utf-8", body: modHtml },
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

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__modNodes = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            let lastPeak = 0;
            const origCreateGain = OrigCtx.prototype.createGain;
            OrigCtx.prototype.createGain = function () {
              const g = origCreateGain.apply(this, arguments);
              const origRamp = g.gain.linearRampToValueAtTime.bind(g.gain);
              g.gain.linearRampToValueAtTime = function (v, t) {
                lastPeak = v;
                return origRamp(v, t);
              };
              return g;
            };
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              let f0 = 0;
              const origSet = osc.frequency.setValueAtTime.bind(osc.frequency);
              osc.frequency.setValueAtTime = function (v, t) {
                f0 = v;
                return origSet(v, t);
              };
              const origStart = osc.start;
              osc.start = function () {
                window.__modNodes.push({ f0, peak: lastPeak });
                return origStart.apply(this, arguments);
              };
              return osc;
            };
          }
        `,
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url: `${url}/modifiers.html` });
      await loaded;

      const res = await cdp.evaluate(`(() => {
        document.getElementById('btn-scaled').click();
        document.getElementById('btn-invalid').click();
        document.getElementById('btn-silent').click();
        return window.__modNodes;
      })()`);

      assert.equal(res.length, 2);
      assert.ok(Math.abs(res[0].f0 - 587 * 1.1) < 1e-3);
      assert.ok(Math.abs(res[0].peak - 0.032 * 0.6) < 1e-5);
      assert.ok(Math.abs(res[1].f0 - 587) < 1e-3);
      assert.ok(Math.abs(res[1].peak - 0.032) < 1e-5);

      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });

  it("executes all 4 interactive HTML recipes from examples/*.md in Chromium with 0 errors", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    function extractHtmlRecipe(md) {
      const match = md.match(/```html\n([\s\S]*?)\n```/);
      assert.ok(match, "Expected ```html fenced recipe in markdown");
      return match[1].replace(
        /<script\s+defer\s+src="https:\/\/cdn\.jsdelivr\.net\/gh\/roier\/tono@[^"]+\/dist\/tono\.min\.js"[\s\S]*?<\/script>/,
        '<script defer src="/dist/tono.min.js"></script>',
      );
    }

    const [navbarHtml, switchHtml, formHtml, modalHtml] = [
      "examples/navbar.md",
      "examples/segmented-switch.md",
      "examples/form-validation.md",
      "examples/accessible-modal.md",
    ].map((rel) => extractHtmlRecipe(fs.readFileSync(path.join(rootDir, rel), "utf8")));

    const { server, url } = await startStaticServer({
      "/recipe-navbar.html": { mime: "text/html; charset=utf-8", body: navbarHtml },
      "/recipe-switch.html": { mime: "text/html; charset=utf-8", body: switchHtml },
      "/recipe-form.html": { mime: "text/html; charset=utf-8", body: formHtml },
      "/recipe-modal.html": { mime: "text/html; charset=utf-8", body: modalHtml },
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

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__recipeOscs = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            let lastPeak = 0;
            const origCreateGain = OrigCtx.prototype.createGain;
            OrigCtx.prototype.createGain = function () {
              const g = origCreateGain.apply(this, arguments);
              const origRamp = g.gain.linearRampToValueAtTime.bind(g.gain);
              g.gain.linearRampToValueAtTime = function (v, t) {
                lastPeak = v;
                return origRamp(v, t);
              };
              return g;
            };
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              let f0 = 0;
              const origSet = osc.frequency.setValueAtTime.bind(osc.frequency);
              osc.frequency.setValueAtTime = function (v, t) {
                f0 = v;
                return origSet(v, t);
              };
              const origStart = osc.start;
              osc.start = function () {
                window.__recipeOscs.push({ f0, peak: lastPeak });
                return origStart.apply(this, arguments);
              };
              return osc;
            };
          }
        `,
      });

      const visit = async (route) => {
        const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
        await cdp.send("Page.navigate", { url: `${url}${route}` });
        await loaded;
      };

      // 1. Navbar recipe: menu open/close + Escape + mute toggle
      await visit("/recipe-navbar.html");
      const navRes = await cdp.evaluate(`(() => {
        const btn = document.getElementById('tools-btn');
        const menu = document.getElementById('tools-menu');
        btn.click();
        const expandedAfterOpen = btn.getAttribute('aria-expanded');
        const tonoAfterOpen = btn.getAttribute('data-tono');
        const hiddenAfterOpen = menu.hidden;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return {
          expandedAfterOpen,
          tonoAfterOpen,
          hiddenAfterOpen,
          expandedAfterEsc: btn.getAttribute('aria-expanded'),
          hiddenAfterEsc: menu.hidden,
          oscsCount: window.__recipeOscs.length,
        };
      })()`);
      assert.deepEqual(navRes, {
        expandedAfterOpen: "true",
        tonoAfterOpen: "zoom-out",
        hiddenAfterOpen: false,
        expandedAfterEsc: "false",
        hiddenAfterEsc: true,
        oscsCount: 2,
      });

      // 2. Segmented switch recipe: click + ArrowRight keyboard navigation with stepped pitch
      await visit("/recipe-switch.html");
      const switchRes = await cdp.evaluate(`(() => {
        const specs = document.getElementById('tab-specs');
        const audio = document.getElementById('tab-audio');
        specs.click();
        specs.focus();
        specs.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        return {
          audioSelected: audio.getAttribute('aria-selected'),
          audioPanelHidden: document.getElementById('panel-audio').hidden,
          specsPanelHidden: document.getElementById('panel-specs').hidden,
          oscs: window.__recipeOscs,
        };
      })()`);
      assert.equal(switchRes.audioSelected, "true");
      assert.equal(switchRes.audioPanelHidden, false);
      assert.equal(switchRes.specsPanelHidden, true);
      assert.equal(switchRes.oscs.length, 2);
      assert.ok(Math.abs(switchRes.oscs[1].f0 - 587 * 1.06) < 1e-3);
      assert.ok(Math.abs(switchRes.oscs[1].peak - 0.032 * 0.8) < 1e-5);

      // 3. Form validation recipe: invalid submit -> error (2 oscs), valid submit -> confirm (3 oscs)
      await visit("/recipe-form.html");
      const formRes = await cdp.evaluate(`(() => {
        const form = document.getElementById('release-form');
        const email = document.getElementById('email-input');
        const project = document.getElementById('project-input');
        const status = document.getElementById('form-status');
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        const invalidState = status.getAttribute('data-state');
        const oscsAfterError = window.__recipeOscs.length;
        const focusedInvalid = document.activeElement === email;
        email.value = 'dev@roier.systems';
        project.value = 'Tono';
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        return {
          invalidState,
          oscsAfterError,
          focusedInvalid,
          validState: status.getAttribute('data-state'),
          oscsAfterConfirm: window.__recipeOscs.length,
        };
      })()`);
      assert.deepEqual(formRes, {
        invalidState: "err",
        oscsAfterError: 2,
        focusedInvalid: true,
        validState: "ok",
        oscsAfterConfirm: 5,
      });

      // 4. Accessible modal recipe: open -> zoom-in, cancel -> zoom-out, confirm -> confirm (3 oscs)
      await visit("/recipe-modal.html");
      const modalRes = await cdp.evaluate(`(() => {
        const dialog = document.getElementById('publish-dialog');
        const openBtn = document.getElementById('open-modal-btn');
        const cancelBtn = document.getElementById('cancel-btn');
        const confirmBtn = document.getElementById('confirm-btn');
        openBtn.click();
        const openAfterClick = dialog.open;
        cancelBtn.click();
        const openAfterCancel = dialog.open;
        openBtn.click();
        confirmBtn.click();
        return {
          openAfterClick,
          openAfterCancel,
          openAfterConfirm: dialog.open,
          oscsCount: window.__recipeOscs.length,
        };
      })()`);
      assert.deepEqual(modalRes, {
        openAfterClick: true,
        openAfterCancel: false,
        openAfterConfirm: false,
        oscsCount: 6,
      });

      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });

  it("synthesizes programmatic attack/decay envelopes, pitchEnd sweeps, and BiquadFilterNode in Chromium", async () => {
    const chromePath = findChromeBinary();
    assert.ok(chromePath, "Chromium binary not found for browser test");

    const dspHtml = `<!doctype html>
      <html lang="en">
        <head><meta charset="utf-8" /></head>
        <body>
          <button id="dsp-btn" type="button">Play DSP</button>
          <button id="custom-btn" type="button">Play Custom</button>
          <script type="module">
            import { createTono } from "/dist/index.mjs";
            const t = createTono({ storageKey: false });
            t.registerPreset("pad", [
              {
                f0: 400,
                f1: 400,
                d: 0.1,
                g: 0.03,
                attack: 0.03,
                decay: 0.15,
                filter: { type: "lowpass", frequency: 850, Q: 2.0 },
              },
            ]);
            document.getElementById("dsp-btn").addEventListener("click", () => {
              t.play("confirm", {
                pitch: 1.0,
                pitchEnd: 1.4,
                attack: 0.05,
                decay: 0.22,
                filter: { type: "bandpass", frequency: 1350, Q: 3.2 },
              });
            });
            document.getElementById("custom-btn").addEventListener("click", () => {
              t.play("pad", { filter: { frequency: 1100 } });
            });
          </script>
        </body>
      </html>`;

    const { server, url } = await startStaticServer({
      "/dsp.html": { mime: "text/html; charset=utf-8", body: dspHtml },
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

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `
          window.__dspFilters = [];
          window.__dspFreqRamps = [];
          const OrigCtx = window.AudioContext || window.webkitAudioContext;
          if (OrigCtx) {
            const origCreateFilter = OrigCtx.prototype.createBiquadFilter;
            OrigCtx.prototype.createBiquadFilter = function () {
              const f = origCreateFilter.apply(this, arguments);
              const rec = { type: () => f.type, freq: null, q: null };
              const origFreqSet = f.frequency.setValueAtTime.bind(f.frequency);
              f.frequency.setValueAtTime = function (v, t) {
                rec.freq = v;
                return origFreqSet(v, t);
              };
              const origQSet = f.Q.setValueAtTime.bind(f.Q);
              f.Q.setValueAtTime = function (v, t) {
                rec.q = v;
                return origQSet(v, t);
              };
              window.__dspFilters.push(rec);
              return f;
            };
            const origCreateOsc = OrigCtx.prototype.createOscillator;
            OrigCtx.prototype.createOscillator = function () {
              const osc = origCreateOsc.apply(this, arguments);
              const origRamp = osc.frequency.exponentialRampToValueAtTime.bind(osc.frequency);
              osc.frequency.exponentialRampToValueAtTime = function (v, t) {
                window.__dspFreqRamps.push(v);
                return origRamp(v, t);
              };
              return osc;
            };
          }
        `,
      });

      const loaded = new Promise((resolve) => cdp.on("Page.loadEventFired", resolve));
      await cdp.send("Page.navigate", { url: `${url}/dsp.html` });
      await loaded;

      const dspRes = await cdp.evaluate(`(async () => {
        const tick = () => new Promise((r) => setTimeout(r, 30));
        document.getElementById('dsp-btn').click();
        await tick();
        document.getElementById('custom-btn').click();
        await tick();
        return {
          filters: window.__dspFilters.map((r) => ({
            type: r.type(),
            freq: r.freq,
            q: r.q,
          })),
          ramps: window.__dspFreqRamps,
        };
      })()`);

      assert.equal(dspRes.filters.length, 4);
      assert.equal(dspRes.filters[0].type, "bandpass");
      assert.equal(dspRes.filters[0].freq, 1350);
      assert.ok(Math.abs(dspRes.filters[0].q - 3.2) < 1e-4);
      assert.equal(dspRes.filters[3].type, "lowpass");
      assert.equal(dspRes.filters[3].freq, 1100);
      assert.ok(Math.abs(dspRes.filters[3].q - 2.0) < 1e-4);
      assert.equal(dspRes.ramps.length, 3);
      assert.ok(Math.abs(dspRes.ramps[0] - 523.25 * 1.4) < 1e-2);

      assert.deepEqual(consoleErrors, [], "Expected 0 console errors");
      assert.deepEqual(pageErrors, [], "Expected 0 uncaught page errors");
    } finally {
      await cdp.close();
      server.close();
    }
  });
});
