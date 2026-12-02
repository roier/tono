import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TONO_PRESETS,
  createTono,
  parseTonoAttr,
} from "../dist/index.mjs";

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
});
