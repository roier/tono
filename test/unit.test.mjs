import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as coreMod from "../dist/index.mjs";
import {
  TONO_PRESETS,
  createTono,
  isMuted as defaultIsMuted,
  parseTonoAttr,
  setMuted as defaultSetMuted,
  subscribe as defaultSubscribe,
} from "../dist/index.mjs";
import * as reactMod from "../dist/react.mjs";
import { useTono, useTonoMuted } from "../dist/react.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function createMockAudioContext() {
  const events = [];
  class MockOscillator {
    constructor() {
      this.type = "sine";
      this.frequency = {
        setValueAtTime: (val, t) => events.push({ kind: "freq-set", val, t }),
        exponentialRampToValueAtTime: (val, t) =>
          events.push({ kind: "freq-ramp", val, t }),
      };
    }
    connect() {}
    start(t) {
      events.push({ kind: "start", type: this.type, t });
    }
    stop(t) {
      events.push({ kind: "stop", t });
    }
  }
  class MockGain {
    constructor() {
      this.gain = {
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      };
    }
    connect() {}
  }
  class MockAudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 1.0;
      this.destination = {};
      events.push({ kind: "ctx-created" });
    }
    createOscillator() {
      return new MockOscillator();
    }
    createGain() {
      return new MockGain();
    }
    resume() {
      this.state = "running";
      return Promise.resolve();
    }
  }
  return { MockAudioContext, events };
}

describe("parseTonoAttr", () => {
  it("maps hover-tick shorthand to hover event", () => {
    assert.deepEqual(parseTonoAttr("hover-tick"), { hover: "hover-tick" });
  });

  it("maps click presets shorthand to click event", () => {
    for (const preset of [
      "stage-drop",
      "switch",
      "zoom-in",
      "zoom-out",
      "confirm",
      "error",
      "tap",
    ]) {
      assert.deepEqual(parseTonoAttr(preset), { click: preset });
    }
  });

  it("parses multi-event syntax with hover, click, and focus", () => {
    assert.deepEqual(
      parseTonoAttr("hover:hover-tick click:stage-drop focus:switch"),
      {
        hover: "hover-tick",
        click: "stage-drop",
        focus: "switch",
      },
    );
  });

  it("ignores unknown presets and invalid event names", () => {
    assert.deepEqual(parseTonoAttr("unknown foo:bar click:tap"), {
      click: "tap",
    });
    assert.deepEqual(parseTonoAttr(""), {});
    assert.deepEqual(parseTonoAttr(null), {});
  });
});

describe("TONO_PRESETS & createTono", () => {
  it("exposes all 8 required presets", () => {
    assert.deepEqual([...TONO_PRESETS], [
      "hover-tick",
      "stage-drop",
      "switch",
      "zoom-in",
      "zoom-out",
      "confirm",
      "error",
      "tap",
    ]);
  });

  it("synthesizes oscillators for every preset and respects mute", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const { MockAudioContext, events } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const tono = createTono({ storageKey: false, hoverThrottleMs: 0 });
      assert.equal(tono.isMuted(), false);

      for (const preset of TONO_PRESETS) {
        assert.equal(tono.play(preset), true, `expected ${preset} to play`);
      }

      const starts = events.filter((e) => e.kind === "start");
      // 1 + 2 + 1 + 1 + 1 + 3 + 2 + 2 = 13 scheduled oscillators
      assert.equal(starts.length, 13);

      // Mute suppresses playback unless force: true
      tono.setMuted(true);
      assert.equal(tono.isMuted(), true);
      assert.equal(tono.play("switch"), false);
      assert.equal(tono.play("switch", { force: true }), true);
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("auto-silences when prefers-reduced-motion: reduce is active", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const { MockAudioContext } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = (q) => ({
      matches: q.includes("prefers-reduced-motion"),
    });

    try {
      const respectful = createTono({ storageKey: false });
      assert.equal(respectful.play("confirm"), false);
      assert.equal(respectful.play("confirm", { force: true }), true);

      const overridden = createTono({
        storageKey: false,
        respectReducedMotion: false,
      });
      assert.equal(overridden.play("confirm"), true);
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("throttles rapid hover-tick calls", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const { MockAudioContext } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const tono = createTono({ storageKey: false, hoverThrottleMs: 500 });
      assert.equal(tono.play("hover-tick"), true);
      assert.equal(tono.play("hover-tick"), false);
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("suppresses hover playback on touch and coarse-pointer devices by default", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const { MockAudioContext, events } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;

    const listeners = new Map();
    const mockButton = {
      getAttribute: (name) =>
        name === "tono" ? "hover:hover-tick click:switch" : null,
      closest: (sel) => (sel.includes("[tono]") ? mockButton : null),
      matches: (sel) => sel.includes("[tono]"),
    };
    const mockRoot = {
      querySelectorAll: () => [],
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: (type) => listeners.delete(type),
    };

    try {
      globalThis.matchMedia = (q) => ({
        matches: q.includes("pointer: coarse"),
      });

      const tono = createTono({ storageKey: false, hoverThrottleMs: 0 });
      const unbind = tono.bindDom(mockRoot);
      const onPointerOver = listeners.get("pointerover");
      const onClick = listeners.get("click");

      // Touch pointerType must not fire hover-tick
      onPointerOver({ target: mockButton, relatedTarget: null, pointerType: "touch" });
      assert.equal(events.filter((e) => e.kind === "start").length, 0);

      // Untyped pointerover under (pointer: coarse) must not fire hover-tick
      onPointerOver({ target: mockButton, relatedTarget: null, pointerType: "" });
      assert.equal(events.filter((e) => e.kind === "start").length, 0);

      // Click still fires normally on touch devices
      onClick({ target: mockButton });
      assert.equal(events.filter((e) => e.kind === "start").length, 1);

      // Explicit mouse pointerType still fires hover-tick
      onPointerOver({ target: mockButton, relatedTarget: null, pointerType: "mouse" });
      assert.equal(events.filter((e) => e.kind === "start").length, 2);

      unbind();

      // Opt-out via ignoreTouchHover: false allows touch hover
      const allowTouch = createTono({
        storageKey: false,
        hoverThrottleMs: 0,
        ignoreTouchHover: false,
      });
      const unbind2 = allowTouch.bindDom(mockRoot);
      listeners.get("pointerover")({
        target: mockButton,
        relatedTarget: null,
        pointerType: "touch",
      });
      assert.equal(events.filter((e) => e.kind === "start").length, 3);
      unbind2();
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("notifies subscribe() listeners on setMuted() and supports unsubscribe cleanup", () => {
    const tono = createTono({ storageKey: false, muted: false });
    const logA = [];
    const logB = [];

    const unsubA = tono.subscribe((muted) => logA.push(muted));
    const unsubB = tono.subscribe((muted) => logB.push(muted));

    // Redundant call with same state does not notify
    tono.setMuted(false);
    assert.deepEqual(logA, []);
    assert.deepEqual(logB, []);

    // State change notifies all active subscribers
    tono.setMuted(true);
    assert.deepEqual(logA, [true]);
    assert.deepEqual(logB, [true]);

    // Unsubscribing A stops future notifications to A while B continues receiving them
    unsubA();
    tono.setMuted(false);
    assert.deepEqual(logA, [true]);
    assert.deepEqual(logB, [true, false]);

    // Unsubscribing B stops notifications to B
    unsubB();
    tono.setMuted(true);
    assert.deepEqual(logB, [true, false]);
  });

  it("notifies subscribe() listeners when [tono-toggle] is clicked via bindDom()", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const { MockAudioContext } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    const listeners = new Map();
    const attrs = new Map();
    const mockToggle = {
      setAttribute: (k, v) => attrs.set(k, v),
      closest: (sel) => (sel.includes("tono-toggle") ? mockToggle : null),
      matches: () => false,
    };
    const mockRoot = {
      querySelectorAll: () => [mockToggle],
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: (type) => listeners.delete(type),
    };

    try {
      const tono = createTono({ storageKey: false, muted: false });
      const seen = [];
      const unsub = tono.subscribe((m) => seen.push(m));
      const unbind = tono.bindDom(mockRoot);

      listeners.get("click")({ target: mockToggle });
      listeners.get("click")({ target: mockToggle });

      assert.deepEqual(seen, [true, false]);
      assert.equal(attrs.get("aria-pressed"), "false");

      unbind();
      unsub();
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("supports top-level subscribe() on the default instance", () => {
    const prevMuted = defaultIsMuted();
    const seen = [];
    const unsub = defaultSubscribe((m) => seen.push(m));
    try {
      defaultSetMuted(!prevMuted);
      defaultSetMuted(prevMuted);
      assert.deepEqual(seen, [!prevMuted, prevMuted]);
    } finally {
      unsub();
      defaultSetMuted(prevMuted);
    }
  });
});

describe("@roier/tono/react & declaration parity", () => {
  it("exports useTono and useTonoMuted and matches dist/*.d.ts 1:1", async () => {
    assert.equal(typeof useTono, "function");
    assert.equal(typeof useTonoMuted, "function");

    const indexDts = await fs.readFile(
      path.join(rootDir, "dist/index.d.ts"),
      "utf8",
    );
    const reactDts = await fs.readFile(
      path.join(rootDir, "dist/react.d.ts"),
      "utf8",
    );

    for (const exportName of Object.keys(coreMod)) {
      assert.match(
        indexDts,
        new RegExp(`export declare (const|function) ${exportName}\\b`),
        `dist/index.d.ts missing declaration for ${exportName}`,
      );
    }

    for (const exportName of Object.keys(reactMod)) {
      assert.match(
        reactDts,
        new RegExp(`export declare (const|function) ${exportName}\\b`),
        `dist/react.d.ts missing declaration for ${exportName}`,
      );
    }
  });

  it("useTono() returns stable memoized controls for default and custom instances", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const prevMuted = defaultIsMuted();
    const { MockAudioContext, events } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const capturedDefault = [];
      function DefaultProbe() {
        const api = useTono();
        capturedDefault.push(api);
        return React.createElement("span", null, api.presets.length);
      }

      const html1 = renderToStaticMarkup(React.createElement(DefaultProbe));
      const html2 = renderToStaticMarkup(React.createElement(DefaultProbe));
      assert.equal(html1, "<span>8</span>");
      assert.equal(html2, "<span>8</span>");
      assert.equal(capturedDefault[0], capturedDefault[1]);
      assert.equal(capturedDefault[0].presets, TONO_PRESETS);

      assert.equal(capturedDefault[0].toggleMuted(), !prevMuted);
      assert.equal(defaultIsMuted(), !prevMuted);
      assert.equal(capturedDefault[0].setMuted(prevMuted), prevMuted);

      const custom = createTono({ storageKey: false, muted: false });
      let capturedCustom = null;
      function CustomProbe() {
        capturedCustom = useTono(custom);
        return React.createElement("span", null, capturedCustom.presets.length);
      }

      renderToStaticMarkup(React.createElement(CustomProbe));
      assert.ok(capturedCustom);
      assert.equal(capturedCustom.play("confirm"), true);
      assert.equal(events.filter((e) => e.kind === "start").length, 3);
      assert.equal(capturedCustom.toggleMuted(), true);
      assert.equal(custom.isMuted(), true);
      assert.equal(defaultIsMuted(), prevMuted);
    } finally {
      defaultSetMuted(prevMuted);
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("useTonoMuted() returns false safely during SSR via getServerSnapshot", () => {
    const mutedInstance = createTono({ storageKey: false, muted: true });
    assert.equal(mutedInstance.isMuted(), true);

    function MutedProbe({ instance }) {
      const muted = useTonoMuted(instance);
      return React.createElement("output", null, String(muted));
    }

    assert.equal(
      renderToStaticMarkup(React.createElement(MutedProbe, { instance: undefined })),
      "<output>false</output>",
    );
    assert.equal(
      renderToStaticMarkup(React.createElement(MutedProbe, { instance: mutedInstance })),
      "<output>false</output>",
    );
  });
});
