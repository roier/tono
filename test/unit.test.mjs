import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as coreMod from "../dist/index.mjs";
import {
  TONO_PRESETS,
  createTono,
  isMuted as defaultIsMuted,
  parseTonoAttr,
  parseTonoModifiers,
  play as defaultPlay,
  registerPreset as defaultRegisterPreset,
  setMuted as defaultSetMuted,
  subscribe as defaultSubscribe,
} from "../dist/index.mjs";
import * as reactMod from "../dist/react.mjs";
import { useTono, useTonoMuted } from "../dist/react.mjs";
import * as svelteMod from "../dist/svelte.mjs";
import {
  createTonoAction,
  createTonoMutedStore,
  tono as svelteTono,
  tonoMuted,
} from "../dist/svelte.mjs";
import * as vueMod from "../dist/vue.mjs";
import {
  createTonoDirective,
  createTonoPlugin,
  tonoPlugin,
  vTono,
} from "../dist/vue.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function createMockAudioContext(initialState = "running") {
  const events = [];
  const oscillators = [];
  const gains = [];
  const filters = [];
  const contexts = [];
  class MockOscillator {
    constructor() {
      this.type = "sine";
      this.onended = null;
      this.disconnected = false;
      this.frequency = {
        setValueAtTime: (val, t) => events.push({ kind: "freq-set", val, t }),
        exponentialRampToValueAtTime: (val, t) =>
          events.push({ kind: "freq-ramp", val, t }),
      };
      oscillators.push(this);
    }
    connect(dest) {
      events.push({ kind: "osc-connect", dest });
    }
    disconnect() {
      this.disconnected = true;
      events.push({ kind: "osc-disconnect" });
    }
    start(t) {
      events.push({ kind: "start", type: this.type, t });
    }
    stop(t) {
      events.push({ kind: "stop", t });
    }
  }
  class MockGain {
    constructor() {
      this.disconnected = false;
      this.gain = {
        setValueAtTime: (val, t) => events.push({ kind: "gain-set", val, t }),
        linearRampToValueAtTime: (val, t) =>
          events.push({ kind: "gain-peak", val, t }),
        exponentialRampToValueAtTime: (val, t) =>
          events.push({ kind: "gain-end", val, t }),
      };
      gains.push(this);
    }
    connect(dest) {
      events.push({ kind: "gain-connect", dest });
    }
    disconnect() {
      this.disconnected = true;
      events.push({ kind: "gain-disconnect" });
    }
  }
  class MockBiquadFilter {
    constructor() {
      this.type = "lowpass";
      this.disconnected = false;
      this.frequency = {
        setValueAtTime: (val, t) =>
          events.push({ kind: "filter-freq", val, t }),
      };
      this.Q = {
        setValueAtTime: (val, t) => events.push({ kind: "filter-q", val, t }),
      };
      this.gain = {
        setValueAtTime: (val, t) =>
          events.push({ kind: "filter-gain", val, t }),
      };
      filters.push(this);
    }
    connect(dest) {
      events.push({ kind: "filter-connect", dest });
    }
    disconnect() {
      this.disconnected = true;
      events.push({ kind: "filter-disconnect" });
    }
  }
  class MockAudioContext {
    constructor() {
      this.state = initialState;
      this.currentTime = 1.0;
      this.destination = { kind: "destination" };
      contexts.push(this);
      events.push({ kind: "ctx-created" });
    }
    createOscillator() {
      return new MockOscillator();
    }
    createGain() {
      return new MockGain();
    }
    createBiquadFilter() {
      return new MockBiquadFilter();
    }
    resume() {
      events.push({ kind: "ctx-resume", from: this.state });
      this.state = "running";
      return Promise.resolve();
    }
    suspend() {
      events.push({ kind: "ctx-suspend", from: this.state });
      this.state = "suspended";
      return Promise.resolve();
    }
  }
  return { MockAudioContext, events, oscillators, gains, filters, contexts };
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

describe("parseTonoModifiers", () => {
  it("parses valid volume [0, 2] and pitch [0.25, 4] attributes", () => {
    assert.deepEqual(parseTonoModifiers("0.6", "1.1"), {
      volume: 0.6,
      pitch: 1.1,
    });
    assert.deepEqual(parseTonoModifiers(" 0 ", " 0.25 "), {
      volume: 0,
      pitch: 0.25,
    });
    assert.deepEqual(parseTonoModifiers("2", "4"), {
      volume: 2,
      pitch: 4,
    });
  });

  it("rejects out-of-bounds, non-finite, and empty modifier values", () => {
    assert.deepEqual(parseTonoModifiers("-0.1", "0"), {});
    assert.deepEqual(parseTonoModifiers("2.01", "4.1"), {});
    assert.deepEqual(parseTonoModifiers("0.6", "0.24"), { volume: 0.6 });
    assert.deepEqual(parseTonoModifiers("99", "1.5"), { pitch: 1.5 });
    assert.deepEqual(parseTonoModifiers("NaN", "Infinity"), {});
    assert.deepEqual(parseTonoModifiers("abc", "-Infinity"), {});
    assert.deepEqual(parseTonoModifiers("", "   "), {});
    assert.deepEqual(parseTonoModifiers(null, undefined), {});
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

  it("shapes acoustic synthesis for editorial, mechanical, and minimal packs", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const runPack = (pack) => {
        const mock = createMockAudioContext();
        globalThis.AudioContext = mock.MockAudioContext;
        const tono = createTono({ storageKey: false, pack });
        assert.equal(tono.play("switch"), true);
        return {
          start: mock.events.find((e) => e.kind === "start"),
          stop: mock.events.find((e) => e.kind === "stop"),
          freq: mock.events.find((e) => e.kind === "freq-set"),
          gain: mock.events.find((e) => e.kind === "gain-peak"),
        };
      };

      const editorial = runPack("editorial");
      const mechanical = runPack("mechanical");
      const minimal = runPack("minimal");

      // Editorial keeps default sine wave, 587 Hz start, 0.065s duration, 0.032 peak gain
      assert.equal(editorial.start.type, "sine");
      assert.equal(editorial.freq.val, 587);
      assert.equal(editorial.gain.val, 0.032);

      // Mechanical uses crisp triangle wave, higher pitch, shorter duration, punchier gain
      assert.equal(mechanical.start.type, "triangle");
      assert.ok(mechanical.freq.val > editorial.freq.val);
      assert.ok(mechanical.stop.t < editorial.stop.t);
      assert.ok(mechanical.gain.val > editorial.gain.val);

      // Minimal forces pure sine wave, lower pitch, shorter duration, softer gain
      assert.equal(minimal.start.type, "sine");
      assert.ok(minimal.freq.val < editorial.freq.val);
      assert.ok(minimal.stop.t < editorial.stop.t);
      assert.ok(minimal.gain.val < editorial.gain.val);

      // Minimal also converts triangle-based presets (like hover-tick) to pure sine
      const minHoverMock = createMockAudioContext();
      globalThis.AudioContext = minHoverMock.MockAudioContext;
      const minTono = createTono({ storageKey: false, pack: "minimal" });
      assert.equal(minTono.play("hover-tick"), true);
      assert.equal(
        minHoverMock.events.find((e) => e.kind === "start").type,
        "sine",
      );
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("supports custom preset registration on instances, bindDom, and top-level ESM", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const prevMuted = defaultIsMuted();
    const { MockAudioContext, events } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const a = createTono({ storageKey: false });
      const b = createTono({ storageKey: false });

      assert.equal(a.play("brand-chime"), false);
      a.registerPreset("Brand-Chime", [
        { f0: 500, f1: 750, d: 0.05, g: 0.03, t: "sawtooth" },
        { f0: 750, f1: 1000, d: 0.06, g: 0.025, w: 0.03 },
      ]);
      // Ignored invalid registrations
      a.registerPreset("   ", [{ f0: 440, f1: 440, d: 0.05, g: 0.02 }]);
      a.registerPreset("empty-preset", []);
      assert.equal(a.play("empty-preset"), false);

      // Isolated to instance `a`
      assert.equal(b.play("brand-chime"), false);
      assert.equal(a.play("brand-chime"), true);
      const starts = events.filter((e) => e.kind === "start");
      assert.equal(starts.length, 2);
      assert.equal(starts[0].type, "sawtooth");
      assert.equal(starts[1].type, "sine");

      // Works via delegated DOM attribute on bound instance
      const domListeners = new Map();
      const customBtn = {
        getAttribute: (k) => (k === "tono" ? "click:brand-chime" : null),
        closest: (sel) => (sel.includes("[tono]") ? customBtn : null),
        matches: (sel) => sel.includes("[tono]"),
      };
      const mockRoot = {
        querySelectorAll: () => [],
        addEventListener: (t, fn) => domListeners.set(t, fn),
        removeEventListener: (t) => domListeners.delete(t),
      };
      const unbind = a.bindDom(mockRoot);
      domListeners.get("click")({ target: customBtn });
      assert.equal(events.filter((e) => e.kind === "start").length, 4);
      unbind();

      // Top-level ESM registerPreset + play
      defaultSetMuted(false);
      defaultRegisterPreset("top-chime", [
        { f0: 660, f1: 880, d: 0.04, g: 0.02 },
      ]);
      assert.equal(defaultPlay("top-chime"), true);
      assert.equal(events.filter((e) => e.kind === "start").length, 5);
    } finally {
      defaultSetMuted(prevMuted);
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("recovers Safari/iOS interrupted AudioContext and disconnects nodes on osc.onended", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const mock = createMockAudioContext("interrupted");
    globalThis.AudioContext = mock.MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const tono = createTono({ storageKey: false });
      assert.equal(tono.play("tap"), true);

      // Interrupted state triggered resume()
      const resumes = mock.events.filter((e) => e.kind === "ctx-resume");
      assert.equal(resumes.length, 1);
      assert.equal(resumes[0].from, "interrupted");
      assert.equal(mock.contexts[0].state, "running");

      // Simulated subsequent interruption recovers again on next play
      mock.contexts[0].state = "interrupted";
      assert.equal(tono.play("switch"), true);
      assert.equal(
        mock.events.filter((e) => e.kind === "ctx-resume").length,
        2,
      );

      // Every scheduled oscillator attaches onended and disconnects both osc & gain
      assert.equal(mock.oscillators.length, 3);
      assert.equal(mock.gains.length, 3);
      for (let i = 0; i < mock.oscillators.length; i++) {
        assert.equal(typeof mock.oscillators[i].onended, "function");
        mock.oscillators[i].onended();
        assert.equal(mock.oscillators[i].disconnected, true);
        assert.equal(mock.gains[i].disconnected, true);
      }

      // Closed AudioContext is transparently recreated
      mock.contexts[0].state = "closed";
      assert.equal(tono.play("switch"), true);
      assert.equal(mock.contexts.length, 2);
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("suspends/resumes AudioContext on visibilitychange and cleans up on unbind()", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const mock = createMockAudioContext("running");
    globalThis.AudioContext = mock.MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    const docListeners = new Map();
    const mockDoc = {
      visibilityState: "visible",
      querySelectorAll: () => [],
      addEventListener: (type, fn) => docListeners.set(type, fn),
      removeEventListener: (type, fn) => {
        if (docListeners.get(type) === fn) docListeners.delete(type);
      },
    };

    try {
      const tono = createTono({ storageKey: false, muted: false });
      const unbind = tono.bindDom(mockDoc);
      assert.equal(typeof docListeners.get("visibilitychange"), "function");

      // Trigger AudioContext creation first
      assert.equal(tono.play("switch"), true);
      assert.equal(mock.contexts[0].state, "running");

      // Tab hidden -> suspends running AudioContext
      mockDoc.visibilityState = "hidden";
      docListeners.get("visibilitychange")();
      assert.equal(mock.contexts[0].state, "suspended");
      assert.equal(
        mock.events.filter((e) => e.kind === "ctx-suspend").length,
        1,
      );

      // Tab visible while unmuted -> resumes AudioContext
      mockDoc.visibilityState = "visible";
      docListeners.get("visibilitychange")();
      assert.equal(mock.contexts[0].state, "running");
      assert.equal(
        mock.events.filter((e) => e.kind === "ctx-resume").length,
        1,
      );

      // Tab hidden -> suspends, then mute -> tab visible does NOT resume
      mockDoc.visibilityState = "hidden";
      docListeners.get("visibilitychange")();
      assert.equal(mock.contexts[0].state, "suspended");
      tono.setMuted(true);
      mockDoc.visibilityState = "visible";
      docListeners.get("visibilitychange")();
      assert.equal(mock.contexts[0].state, "suspended");

      // Unbind removes visibilitychange listener cleanly
      unbind();
      assert.equal(docListeners.has("visibilitychange"), false);
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("applies per-element volume and pitch attribute modifiers in bindDom() with bounds validation", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const { MockAudioContext, events } = createMockAudioContext();
    globalThis.AudioContext = MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    const listeners = new Map();
    const makeEl = (attrs) => {
      const el = {
        getAttribute: (name) => attrs[name] ?? null,
        closest: (sel) => (sel.includes("[tono]") ? el : null),
        matches: (sel) => sel.includes("[tono]"),
      };
      return el;
    };
    const mockRoot = {
      querySelectorAll: () => [],
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: (type) => listeners.delete(type),
    };

    try {
      const tono = createTono({ storageKey: false, hoverThrottleMs: 0 });
      const unbind = tono.bindDom(mockRoot);

      // data-tono-volume="0.6" and data-tono-pitch="1.1" scale gain & frequency
      const scaledEl = makeEl({
        "data-tono": "click:switch hover:switch focus:switch",
        "data-tono-volume": "0.6",
        "data-tono-pitch": "1.1",
      });
      listeners.get("click")({ target: scaledEl });
      listeners.get("pointerover")({
        target: scaledEl,
        relatedTarget: null,
        pointerType: "mouse",
      });
      listeners.get("focusin")({ target: scaledEl });

      const freqSets = events.filter((e) => e.kind === "freq-set");
      const gainPeaks = events.filter((e) => e.kind === "gain-peak");
      assert.equal(freqSets.length, 3);
      assert.equal(gainPeaks.length, 3);
      for (const f of freqSets) assert.ok(Math.abs(f.val - 587 * 1.1) < 1e-6);
      for (const g of gainPeaks) assert.ok(Math.abs(g.val - 0.032 * 0.6) < 1e-6);

      // Shorthand tono-volume / tono-pitch attributes work identically
      const shortEl = makeEl({
        tono: "switch",
        "tono-volume": "0.5",
        "tono-pitch": "1.5",
      });
      listeners.get("click")({ target: shortEl });
      assert.ok(Math.abs(events.filter((e) => e.kind === "freq-set").at(-1).val - 587 * 1.5) < 1e-6);
      assert.ok(Math.abs(events.filter((e) => e.kind === "gain-peak").at(-1).val - 0.032 * 0.5) < 1e-6);

      // data-tono-volume="0" silences the element cleanly
      const silentEl = makeEl({
        "data-tono": "switch",
        "data-tono-volume": "0",
      });
      const startsBeforeSilent = events.filter((e) => e.kind === "start").length;
      listeners.get("click")({ target: silentEl });
      assert.equal(events.filter((e) => e.kind === "start").length, startsBeforeSilent);

      // Out-of-bounds modifiers are rejected and fall back to default 1.0 multipliers
      const invalidEl = makeEl({
        "data-tono": "switch",
        "data-tono-volume": "5",
        "data-tono-pitch": "0",
      });
      listeners.get("click")({ target: invalidEl });
      assert.equal(events.filter((e) => e.kind === "freq-set").at(-1).val, 587);
      assert.equal(events.filter((e) => e.kind === "gain-peak").at(-1).val, 0.032);

      unbind();
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("supports programmatic attack/decay envelopes, pitchEnd sweeps, and biquad filters", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const mock = createMockAudioContext();
    globalThis.AudioContext = mock.MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      const tono = createTono({ storageKey: false });

      // 1. Default play without filter creates 0 BiquadFilterNodes
      assert.equal(tono.play("switch"), true);
      assert.equal(mock.filters.length, 0);

      // 2. Programmatic attack, decay, pitchEnd, and biquad filter on built-in preset
      assert.equal(
        tono.play("confirm", {
          pitch: 1.0,
          pitchEnd: 1.5,
          attack: 0.04,
          decay: 0.2,
          filter: { type: "bandpass", frequency: 1400, Q: 3.5, gain: 4 },
        }),
        true,
      );

      // confirm has 3 tones -> 3 BiquadFilterNodes wired gain -> biquad -> destination
      assert.equal(mock.filters.length, 3);
      assert.equal(mock.filters[0].type, "bandpass");
      assert.equal(
        mock.events.filter((e) => e.kind === "filter-freq").at(-1).val,
        1400,
      );
      assert.equal(
        mock.events.filter((e) => e.kind === "filter-q").at(-1).val,
        3.5,
      );
      assert.equal(
        mock.events.filter((e) => e.kind === "filter-gain").at(-1).val,
        4,
      );

      // First note of confirm (w=0): attack=0.04, decay=0.2 => peak at 1.04, end at 1.24, stop at 1.252
      const gainPeaks = mock.events.filter((e) => e.kind === "gain-peak");
      const gainEnds = mock.events.filter((e) => e.kind === "gain-end");
      const stops = mock.events.filter((e) => e.kind === "stop");
      assert.ok(Math.abs(gainPeaks[1].t - 1.04) < 1e-6);
      assert.ok(Math.abs(gainEnds[1].t - 1.24) < 1e-6);
      assert.ok(Math.abs(stops[1].t - 1.252) < 1e-6);

      // Flat-pitch confirm note (523.25 -> 523.25) now sweeps to 523.25 * 1.5
      const freqRamps = mock.events.filter((e) => e.kind === "freq-ramp");
      assert.ok(Math.abs(freqRamps[1].val - 523.25 * 1.5) < 1e-4);

      // osc.onended disconnects osc, gain, and biquad filter cleanly
      const lastOsc = mock.oscillators.at(-1);
      const lastGain = mock.gains.at(-1);
      const lastFilter = mock.filters.at(-1);
      lastOsc.onended();
      assert.equal(lastOsc.disconnected, true);
      assert.equal(lastGain.disconnected, true);
      assert.equal(lastFilter.disconnected, true);

      // 3. Custom preset with per-tone envelope + filter, plus clamping and partial override
      tono.registerPreset("warm-pad", [
        {
          f0: 330,
          f1: 220,
          d: 0.1,
          g: 0.04,
          attack: 0.03,
          decay: 0.12,
          filter: { type: "lowpass", frequency: 900, Q: 2.2 },
        },
      ]);
      assert.equal(
        tono.play("warm-pad", {
          filter: { frequency: 99999, Q: 0 },
        }),
        true,
      );
      assert.equal(mock.filters.at(-1).type, "lowpass");
      assert.equal(
        mock.events.filter((e) => e.kind === "filter-freq").at(-1).val,
        20000,
      );
      assert.equal(
        mock.events.filter((e) => e.kind === "filter-q").at(-1).val,
        0.0001,
      );

      // 4. Invalid negative/NaN/Infinity envelope and pitchEnd options fall back safely
      assert.equal(
        tono.play("switch", {
          attack: -1,
          decay: Number.NaN,
          pitch: 1.2,
          pitchEnd: 0,
        }),
        true,
      );
      assert.ok(
        Math.abs(
          mock.events.filter((e) => e.kind === "freq-ramp").at(-1).val -
            740 * 1.2,
        ) < 1e-4,
      );
    } finally {
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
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
    assert.match(indexDts, /export interface TonoFilterOptions\b/);
    assert.doesNotMatch(indexDts, /\.\/engine/);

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

function createMockElement() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
    dispatch(type, ev = {}) {
      listeners.get(type)?.(ev);
    },
  };
}

describe("@roier/tono/vue & @roier/tono/svelte & declaration parity", () => {
  it("exports Vue and Svelte helpers and matches dist/*.d.ts 1:1", async () => {
    const [vueDts, svelteDts, elementDts] = await Promise.all([
      fs.readFile(path.join(rootDir, "dist/vue.d.ts"), "utf8"),
      fs.readFile(path.join(rootDir, "dist/svelte.d.ts"), "utf8"),
      fs.readFile(path.join(rootDir, "dist/element.d.ts"), "utf8"),
    ]);

    for (const exportName of Object.keys(vueMod)) {
      assert.match(
        vueDts,
        new RegExp(`export declare (const|function) ${exportName}\\b`),
        `dist/vue.d.ts missing declaration for ${exportName}`,
      );
    }

    for (const exportName of Object.keys(svelteMod)) {
      assert.match(
        svelteDts,
        new RegExp(`export declare (const|function) ${exportName}\\b`),
        `dist/svelte.d.ts missing declaration for ${exportName}`,
      );
    }

    assert.match(elementDts, /export declare function attachTonoElement\b/);
  });

  it("vTono & tonoPlugin handle mounted, arg/modifiers, updated, unmounted, and SSR", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const prevMuted = defaultIsMuted();
    const mock = createMockAudioContext();
    globalThis.AudioContext = mock.MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      defaultSetMuted(false);

      // SSR safety
      assert.deepEqual(vTono.getSSRProps(), {});

      // Plugin registration
      const registered = new Map();
      const fakeApp = {
        directive(name, dir) {
          registered.set(name, dir);
          return fakeApp;
        },
      };
      tonoPlugin.install(fakeApp);
      assert.equal(registered.get("tono"), vTono);

      // Default vTono listener lifecycle (mounted, arg, modifiers, updated, unmounted)
      const defaultEl = createMockElement();
      vTono.mounted(defaultEl, { value: "stage-drop" });
      assert.deepEqual([...defaultEl.listeners.keys()], ["click"]);
      vTono.updated(defaultEl, { value: "tap", arg: "hover" });
      assert.deepEqual([...defaultEl.listeners.keys()], ["pointerenter"]);
      vTono.updated(defaultEl, { value: "switch", modifiers: { focus: true } });
      assert.deepEqual([...defaultEl.listeners.keys()], ["focusin"]);
      vTono.updated(defaultEl, { value: false });
      assert.deepEqual([...defaultEl.listeners.keys()], []);
      vTono.updated(defaultEl, { value: "switch" });
      vTono.unmounted(defaultEl);
      assert.deepEqual([...defaultEl.listeners.keys()], []);

      // Isolated instance directive verifies exact Web Audio oscillator synthesis & touch guard
      const instance = createTono({ storageKey: false, hoverThrottleMs: 0 });
      const dir = createTonoDirective(instance);
      const el = createMockElement();
      dir.mounted(el, { value: "stage-drop" });
      assert.deepEqual([...el.listeners.keys()], ["click"]);
      el.dispatch("click");
      assert.equal(mock.events.filter((e) => e.kind === "start").length, 2);

      // Update with binding.arg = "hover" and bare preset
      dir.updated(el, { value: "tap", arg: "hover" });
      assert.deepEqual([...el.listeners.keys()], ["pointerenter"]);
      // Touch pointerType suppressed
      el.dispatch("pointerenter", { pointerType: "touch" });
      assert.equal(mock.events.filter((e) => e.kind === "start").length, 2);
      // Mouse pointerType plays tap (2 oscs)
      el.dispatch("pointerenter", { pointerType: "mouse" });
      assert.equal(mock.events.filter((e) => e.kind === "start").length, 4);

      // Update with modifier focus + object options
      dir.updated(el, {
        value: { preset: "confirm", volume: 0.5, pitch: 1.2 },
        modifiers: { focus: true },
      });
      assert.deepEqual([...el.listeners.keys()], ["focusin"]);
      el.dispatch("focusin");
      assert.equal(mock.events.filter((e) => e.kind === "start").length, 7);

      // Disable with false -> removes all listeners
      dir.updated(el, { value: false });
      assert.deepEqual([...el.listeners.keys()], []);

      // Re-enable then unmount -> cleans up all listeners
      dir.updated(el, { value: "switch" });
      assert.deepEqual([...el.listeners.keys()], ["click"]);
      dir.unmounted(el);
      assert.deepEqual([...el.listeners.keys()], []);

      // Mechanical pack plugin + directive
      const mech = createTono({ storageKey: false, pack: "mechanical" });
      const mechDir = createTonoDirective(mech);
      const mechPlugin = createTonoPlugin(mech);
      const mechReg = new Map();
      mechPlugin.install({
        directive(name, d) {
          mechReg.set(name, d);
        },
      });
      assert.ok(mechReg.get("tono"));

      const el2 = createMockElement();
      mechDir.mounted(el2, { value: "switch" });
      el2.dispatch("click");
      const lastStart = mock.events.filter((e) => e.kind === "start").at(-1);
      assert.equal(lastStart.type, "triangle");
      mechDir.unmounted(el2);
    } finally {
      defaultSetMuted(prevMuted);
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });

  it("Svelte action use:tono & tonoMuted store support update, destroy, custom instances, and Svelte store contract", () => {
    const prevAudio = globalThis.AudioContext;
    const prevMatch = globalThis.matchMedia;
    const prevMuted = defaultIsMuted();
    const mock = createMockAudioContext();
    globalThis.AudioContext = mock.MockAudioContext;
    globalThis.matchMedia = () => ({ matches: false });

    try {
      defaultSetMuted(false);

      // Default action lifecycle
      const defaultNode = createMockElement();
      const defaultAction = svelteTono(defaultNode, "hover:hover-tick click:tap");
      assert.deepEqual([...defaultNode.listeners.keys()].sort(), [
        "click",
        "pointerenter",
      ]);
      defaultAction.update(null);
      assert.deepEqual([...defaultNode.listeners.keys()], []);
      defaultAction.update("confirm");
      assert.deepEqual([...defaultNode.listeners.keys()], ["click"]);
      defaultAction.destroy();
      assert.deepEqual([...defaultNode.listeners.keys()], []);

      // Isolated instance verifies Web Audio synthesis, force: true while muted, and pack profile
      const instance = createTono({ storageKey: false, hoverThrottleMs: 0 });
      const node = createMockElement();
      const action = svelteTono(node, {
        hover: "hover-tick",
        click: "tap",
        instance,
      });
      assert.deepEqual([...node.listeners.keys()].sort(), [
        "click",
        "pointerenter",
      ]);
      node.dispatch("click");
      assert.equal(mock.events.filter((e) => e.kind === "start").length, 2);

      // Update to object options with force: true while muted, plus envelope & filter forwarding
      instance.setMuted(true);
      action.update({
        click: "switch",
        volume: 0.6,
        pitchEnd: 1.5,
        attack: 0.02,
        decay: 0.14,
        filter: { type: "highpass", frequency: 450, Q: 1.2 },
        force: true,
        instance,
      });
      assert.deepEqual([...node.listeners.keys()], ["click"]);
      node.dispatch("click");
      assert.equal(mock.events.filter((e) => e.kind === "start").length, 3);
      assert.equal(mock.filters.at(-1).type, "highpass");
      assert.equal(
        mock.events.filter((e) => e.kind === "filter-freq").at(-1).val,
        450,
      );
      assert.ok(
        Math.abs(
          mock.events.filter((e) => e.kind === "freq-ramp").at(-1).val -
            740 * 1.5,
        ) < 1e-4,
      );
      action.destroy();
      assert.deepEqual([...node.listeners.keys()], []);

      // Custom isolated instance via createTonoAction & createTonoMutedStore
      const custom = createTono({
        storageKey: false,
        pack: "minimal",
        muted: true,
      });
      const customAction = createTonoAction(custom);
      const customNode = createMockElement();
      const customHandle = customAction(customNode, {
        preset: "hover-tick",
        force: true,
      });
      customNode.dispatch("pointerenter", { pointerType: "mouse" });
      assert.equal(
        mock.events.filter((e) => e.kind === "start").at(-1).type,
        "sine",
      );
      customHandle.destroy();

      // Svelte store contract: immediate synchronous emission on subscribe() + live updates
      const customSeen = [];
      const store = createTonoMutedStore(custom);
      const unsubCustom = store.subscribe((m) => customSeen.push(m));
      assert.deepEqual(customSeen, [true]);
      assert.equal(store.isMuted(), true);
      assert.equal(store.toggleMuted(), false);
      assert.equal(store.setMuted(true), true);
      assert.deepEqual(customSeen, [true, false, true]);
      unsubCustom();
      store.toggleMuted();
      assert.deepEqual(customSeen, [true, false, true]);

      // Default singleton store syncs with defaultSetMuted
      defaultSetMuted(false);
      const defaultSeen = [];
      const unsubDefault = tonoMuted.subscribe((m) => defaultSeen.push(m));
      defaultSetMuted(true);
      assert.deepEqual(defaultSeen, [false, true]);
      unsubDefault();

      // Element attribute modifiers (data-tono-volume / data-tono-pitch) fall back cleanly
      // and allow explicit JS options to override individual fields
      const attrAttrs = {
        "data-tono-volume": "0.5",
        "data-tono-pitch": "1.2",
      };
      const attrEl = {
        ...createMockElement(),
        getAttribute: (k) => attrAttrs[k] ?? null,
      };
      const attrInst = createTono({ storageKey: false });
      const attrAction = createTonoAction(attrInst)(attrEl, "switch");
      attrEl.dispatch("click");
      assert.ok(
        Math.abs(mock.events.filter((e) => e.kind === "freq-set").at(-1).val - 587 * 1.2) < 1e-6,
      );
      assert.ok(
        Math.abs(mock.events.filter((e) => e.kind === "gain-peak").at(-1).val - 0.032 * 0.5) < 1e-6,
      );
      attrAction.update({ click: "switch", volume: 0.8 });
      attrEl.dispatch("click");
      assert.ok(
        Math.abs(mock.events.filter((e) => e.kind === "freq-set").at(-1).val - 587 * 1.2) < 1e-6,
      );
      assert.ok(
        Math.abs(mock.events.filter((e) => e.kind === "gain-peak").at(-1).val - 0.032 * 0.8) < 1e-6,
      );
      attrAction.destroy();
    } finally {
      defaultSetMuted(prevMuted);
      globalThis.AudioContext = prevAudio;
      globalThis.matchMedia = prevMatch;
    }
  });
});

describe("build telemetry & SRI manifest", () => {
  it("generates accurate raw, gzip, brotli, and sha384 SRI hashes in dist/sri.json and README.md", async () => {
    const [pkgRaw, sriRaw, readmeRaw] = await Promise.all([
      fs.readFile(path.join(rootDir, "package.json"), "utf8"),
      fs.readFile(path.join(rootDir, "dist/sri.json"), "utf8"),
      fs.readFile(path.join(rootDir, "README.md"), "utf8"),
    ]);

    const pkg = JSON.parse(pkgRaw);
    const sri = JSON.parse(sriRaw);

    assert.equal(sri.name, pkg.name);
    assert.equal(sri.version, pkg.version);
    assert.equal(
      sri.cdnUrl,
      `https://cdn.jsdelivr.net/gh/roier/tono@${pkg.version}/dist/tono.min.js`,
    );

    const expectedFiles = [
      "dist/tono.min.js",
      "dist/index.mjs",
      "dist/react.mjs",
      "dist/element.mjs",
      "dist/vue.mjs",
      "dist/svelte.mjs",
    ];
    assert.deepEqual(Object.keys(sri.files), expectedFiles);

    for (const relPath of expectedFiles) {
      const buf = await fs.readFile(path.join(rootDir, relPath));
      const entry = sri.files[relPath];
      const expectedGz = gzipSync(buf, { level: 9 }).byteLength;
      const expectedBr = brotliCompressSync(buf, {
        params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
      }).byteLength;
      const expectedHash = `sha384-${createHash("sha384").update(buf).digest("base64")}`;

      assert.equal(entry.raw, buf.byteLength, `raw mismatch for ${relPath}`);
      assert.equal(entry.gzip, expectedGz, `gzip mismatch for ${relPath}`);
      assert.equal(entry.brotli, expectedBr, `brotli mismatch for ${relPath}`);
      assert.equal(
        entry.integrity,
        expectedHash,
        `SRI hash mismatch for ${relPath}`,
      );
    }

    const cdnEntry = sri.files["dist/tono.min.js"];
    assert.ok(
      cdnEntry.gzip <= 2560,
      `dist/tono.min.js exceeded 2560 B gzip budget (${cdnEntry.gzip} B)`,
    );
    assert.ok(
      readmeRaw.includes(`integrity="${cdnEntry.integrity}"`),
      "README.md CDN SRI integrity hash must match dist/sri.json",
    );
  });

  it("ships valid interactive HTML recipes in examples/*.md with pinned SRI and valid attributes", async () => {
    const sri = JSON.parse(
      await fs.readFile(path.join(rootDir, "dist/sri.json"), "utf8"),
    );
    const expectedIntegrity = sri.files["dist/tono.min.js"].integrity;
    const recipeFiles = [
      "examples/README.md",
      "examples/navbar.md",
      "examples/segmented-switch.md",
      "examples/form-validation.md",
      "examples/accessible-modal.md",
    ];

    for (const relPath of recipeFiles) {
      const md = await fs.readFile(path.join(rootDir, relPath), "utf8");
      assert.ok(
        md.includes(sri.cdnUrl),
        `${relPath} must reference ${sri.cdnUrl}`,
      );
      assert.ok(
        md.includes(`integrity="${expectedIntegrity}"`),
        `${relPath} SRI integrity must match dist/sri.json`,
      );
      assert.ok(
        md.includes("https://lab.roier.systems/tono"),
        `${relPath} must link to live playground`,
      );

      for (const match of md.matchAll(/(?:data-)?tono="([^"]+)"/g)) {
        const parsed = parseTonoAttr(match[1]);
        assert.ok(
          Object.keys(parsed).length > 0,
          `${relPath} contains invalid tono attribute "${match[1]}"`,
        );
      }
      for (const match of md.matchAll(/(?:data-)?tono-volume="([^"]+)"/g)) {
        const mods = parseTonoModifiers(match[1], null);
        assert.notEqual(
          mods.volume,
          undefined,
          `${relPath} contains out-of-bounds volume "${match[1]}"`,
        );
      }
      for (const match of md.matchAll(/(?:data-)?tono-pitch="([^"]+)"/g)) {
        const mods = parseTonoModifiers(null, match[1]);
        assert.notEqual(
          mods.pitch,
          undefined,
          `${relPath} contains out-of-bounds pitch "${match[1]}"`,
        );
      }
    }
  });
});
