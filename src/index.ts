// Tono — Tactile Web Audio micro-sound UI kit (0 KB external audio assets)

export type TonoPreset =
  | "hover-tick"
  | "stage-drop"
  | "switch"
  | "zoom-in"
  | "zoom-out"
  | "confirm"
  | "error"
  | "tap";

export type TonoEvent = "hover" | "click" | "focus";

export interface TonoPlayOptions {
  /** Gain multiplier (default 1) */
  volume?: number;
  /** Frequency multiplier (default 1) */
  pitch?: number;
  /** Play even if muted or prefers-reduced-motion is enabled */
  force?: boolean;
}

export interface TonoConfig {
  /** Initial mute state (overrides localStorage if explicitly set) */
  muted?: boolean;
  /** Global gain multiplier (default 1) */
  volume?: number;
  /** Silence automatically when prefers-reduced-motion: reduce (default true) */
  respectReducedMotion?: boolean;
  /** Suppress hover presets on touch / coarse-pointer devices to avoid double-firing with click (default true) */
  ignoreTouchHover?: boolean;
  /** Minimum ms between hover-tick triggers (default 65) */
  hoverThrottleMs?: number;
  /** localStorage key for mute persistence, or false to disable (default "tono:muted") */
  storageKey?: string | false;
}

export interface TonoInstance {
  readonly presets: readonly TonoPreset[];
  play(preset: TonoPreset, opts?: TonoPlayOptions): boolean;
  setMuted(muted: boolean): boolean;
  isMuted(): boolean;
  subscribe(listener: (muted: boolean) => void): () => void;
  bindDom(root?: Document | Element): () => void;
}

interface ToneSpec {
  /** Start frequency (Hz) */
  f0: number;
  /** End frequency (Hz) */
  f1: number;
  /** Duration (seconds) */
  d: number;
  /** Peak gain */
  g: number;
  /** Oscillator waveform */
  t?: OscillatorType;
  /** Delay offset (seconds) */
  w?: number;
}

const PRESET_RECIPES: Record<TonoPreset, readonly ToneSpec[]> = {
  "hover-tick": [{ f0: 820, f1: 620, d: 0.028, g: 0.022, t: "triangle" }],
  "stage-drop": [
    { f0: 190, f1: 95, d: 0.09, g: 0.05, t: "triangle" },
    { f0: 540, f1: 760, d: 0.12, g: 0.032, t: "sine", w: 0.045 },
  ],
  switch: [{ f0: 587, f1: 740, d: 0.065, g: 0.032, t: "sine" }],
  "zoom-in": [{ f0: 440, f1: 660, d: 0.11, g: 0.042, t: "sine" }],
  "zoom-out": [{ f0: 520, f1: 330, d: 0.095, g: 0.036, t: "sine" }],
  confirm: [
    { f0: 523.25, f1: 523.25, d: 0.24, g: 0.026, t: "sine", w: 0 },
    { f0: 659.25, f1: 659.25, d: 0.24, g: 0.024, t: "sine", w: 0.055 },
    { f0: 783.99, f1: 783.99, d: 0.28, g: 0.024, t: "sine", w: 0.11 },
  ],
  error: [
    { f0: 240, f1: 165, d: 0.075, g: 0.038, t: "triangle", w: 0 },
    { f0: 185, f1: 130, d: 0.09, g: 0.032, t: "triangle", w: 0.085 },
  ],
  tap: [
    { f0: 320, f1: 180, d: 0.038, g: 0.035, t: "triangle" },
    { f0: 140, f1: 90, d: 0.045, g: 0.024, t: "sine" },
  ],
};

export const TONO_PRESETS: readonly TonoPreset[] = Object.freeze(
  Object.keys(PRESET_RECIPES) as TonoPreset[],
);

const PRESET_SET = new Set<string>(TONO_PRESETS);
const ATTR_SELECTOR = "[tono],[data-tono]";
const TOGGLE_SELECTOR = "[tono-toggle],[data-tono-toggle]";

export function parseTonoAttr(
  raw: string | null | undefined,
): Partial<Record<TonoEvent, TonoPreset>> {
  const map: Partial<Record<TonoEvent, TonoPreset>> = {};
  if (!raw) return map;
  const tokens = raw.trim().split(/[\s,;]+/);
  for (const token of tokens) {
    if (!token) continue;
    const colonIdx = token.indexOf(":");
    if (colonIdx !== -1) {
      const ev = token.slice(0, colonIdx).toLowerCase();
      const preset = token.slice(colonIdx + 1).toLowerCase();
      if (
        (ev === "hover" || ev === "click" || ev === "focus") &&
        PRESET_SET.has(preset)
      ) {
        map[ev] = preset as TonoPreset;
      }
    } else {
      const preset = token.toLowerCase();
      if (PRESET_SET.has(preset)) {
        const ev: TonoEvent = preset === "hover-tick" ? "hover" : "click";
        map[ev] = preset as TonoPreset;
      }
    }
  }
  return map;
}

function getAudioCtor(): (typeof AudioContext) | null {
  if (typeof globalThis === "undefined") return null;
  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return g.AudioContext || g.webkitAudioContext || null;
}

function matchQuery(query: string): boolean {
  if (
    typeof globalThis === "undefined" ||
    typeof globalThis.matchMedia !== "function"
  ) {
    return false;
  }
  try {
    return globalThis.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function prefersReducedMotion(): boolean {
  return matchQuery("(prefers-reduced-motion: reduce)");
}

function isCoarsePointer(): boolean {
  return matchQuery("(pointer: coarse)");
}

function readStorage(key: string | false): boolean | null {
  if (!key || typeof globalThis === "undefined") return null;
  try {
    const val = globalThis.localStorage?.getItem(key);
    if (val === "true" || val === "1") return true;
    if (val === "false" || val === "0") return false;
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

function writeStorage(key: string | false, muted: boolean): void {
  if (!key || typeof globalThis === "undefined") return;
  try {
    globalThis.localStorage?.setItem(key, muted ? "true" : "false");
  } catch {
    // Ignore storage access errors
  }
}

function scheduleTone(
  ctx: AudioContext,
  spec: ToneSpec,
  volume: number,
  pitch: number,
): void {
  const now = ctx.currentTime + (spec.w || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = Math.max(0.0002, spec.g * volume);
  const f0 = Math.max(20, spec.f0 * pitch);
  const f1 = Math.max(20, spec.f1 * pitch);

  osc.type = spec.t || "sine";
  osc.frequency.setValueAtTime(f0, now);
  if (f0 !== f1) {
    osc.frequency.exponentialRampToValueAtTime(f1, now + spec.d);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.012, spec.d * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.d);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + spec.d + 0.012);
}

export function createTono(config: TonoConfig = {}): TonoInstance {
  const storageKey =
    config.storageKey === undefined ? "tono:muted" : config.storageKey;
  const respectReducedMotion = config.respectReducedMotion !== false;
  const ignoreTouchHover = config.ignoreTouchHover !== false;
  const baseVolume = config.volume ?? 1;
  const hoverThrottleMs = config.hoverThrottleMs ?? 65;

  const stored = readStorage(storageKey);
  let muted =
    config.muted !== undefined ? config.muted : stored !== null ? stored : false;
  let audioCtx: AudioContext | null = null;
  let lastHoverAt = -Infinity;
  const boundRoots = new Set<Document | Element>();
  const cleanups = new Map<Document | Element, () => void>();
  const listeners = new Set<(muted: boolean) => void>();

  function ensureCtx(): AudioContext | null {
    const Ctor = getAudioCtor();
    if (!Ctor) return null;
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") {
      try {
        void audioCtx.resume().catch(() => {});
      } catch {
        // Ignore resume rejection prior to gesture
      }
    }
    return audioCtx;
  }

  function syncToggleUI(scope?: Document | Element): void {
    const roots: Array<Document | Element> = scope
      ? [scope]
      : boundRoots.size > 0
        ? Array.from(boundRoots)
        : typeof document !== "undefined"
          ? [document]
          : [];
    const val = muted ? "true" : "false";
    for (const root of roots) {
      if ("querySelectorAll" in root) {
        const toggles = root.querySelectorAll(TOGGLE_SELECTOR);
        for (let i = 0; i < toggles.length; i++) {
          const el = toggles[i];
          el.setAttribute("aria-pressed", val);
          el.setAttribute("data-tono-muted", val);
        }
      }
    }
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.setAttribute("data-tono-muted", val);
    }
  }

  function isMuted(): boolean {
    return muted;
  }

  function subscribe(listener: (muted: boolean) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function setMuted(next: boolean): boolean {
    const prev = muted;
    muted = Boolean(next);
    writeStorage(storageKey, muted);
    syncToggleUI();
    if (muted !== prev) {
      for (const listener of listeners) {
        listener(muted);
      }
    }
    return muted;
  }

  function play(preset: TonoPreset, opts: TonoPlayOptions = {}): boolean {
    const recipe = PRESET_RECIPES[preset];
    if (!recipe) return false;
    if (!opts.force) {
      if (muted) return false;
      if (respectReducedMotion && prefersReducedMotion()) return false;
    }

    if (preset === "hover-tick" && !opts.force) {
      const now =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - lastHoverAt < hoverThrottleMs) return false;
      lastHoverAt = now;
    }

    const ctx = ensureCtx();
    if (!ctx) return false;

    const volume = (opts.volume ?? 1) * baseVolume;
    const pitch = opts.pitch ?? 1;
    if (volume <= 0) return false;

    for (let i = 0; i < recipe.length; i++) {
      scheduleTone(ctx, recipe[i], volume, pitch);
    }
    return true;
  }

  function getAttrSpec(el: Element): Partial<Record<TonoEvent, TonoPreset>> {
    const raw = el.getAttribute("tono") ?? el.getAttribute("data-tono");
    return parseTonoAttr(raw);
  }

  function bindDom(root?: Document | Element): () => void {
    const target: Document | Element | null =
      root ?? (typeof document !== "undefined" ? document : null);
    if (!target) return () => {};

    const existing = cleanups.get(target);
    if (existing) return existing;

    boundRoots.add(target);
    syncToggleUI(target);

    const unlock = () => {
      if (!muted) ensureCtx();
    };

    const onClick = (ev: Event) => {
      const node = ev.target as Element | null;
      if (!node || typeof node.closest !== "function") return;

      const toggleEl = node.closest(TOGGLE_SELECTOR);
      if (toggleEl) {
        const nextMuted = setMuted(!muted);
        if (!nextMuted && !toggleEl.matches(ATTR_SELECTOR)) {
          play("switch");
        }
        return;
      }

      const el = node.closest(ATTR_SELECTOR);
      if (!el) return;
      const spec = getAttrSpec(el);
      if (spec.click) play(spec.click);
    };

    const onPointerOver = (ev: Event) => {
      const pe = ev as PointerEvent;
      if (
        ignoreTouchHover &&
        (pe.pointerType === "touch" ||
          (pe.pointerType !== "mouse" &&
            pe.pointerType !== "pen" &&
            isCoarsePointer()))
      ) {
        return;
      }
      const node = pe.target as Element | null;
      if (!node || typeof node.closest !== "function") return;
      const el = node.closest(ATTR_SELECTOR);
      if (!el) return;
      const related = pe.relatedTarget as Element | null;
      if (related && typeof related.closest === "function") {
        if (related.closest(ATTR_SELECTOR) === el) return;
      }
      const spec = getAttrSpec(el);
      if (spec.hover) play(spec.hover);
    };

    const onFocusIn = (ev: Event) => {
      const node = ev.target as Element | null;
      if (!node || typeof node.closest !== "function") return;
      const el = node.closest(ATTR_SELECTOR);
      if (!el) return;
      const spec = getAttrSpec(el);
      if (spec.focus) play(spec.focus);
    };

    const unlockOpts: AddEventListenerOptions = { capture: true, passive: true };
    target.addEventListener("pointerdown", unlock, unlockOpts);
    target.addEventListener("keydown", unlock, unlockOpts);
    target.addEventListener("touchstart", unlock, unlockOpts);
    target.addEventListener("click", onClick);
    target.addEventListener("pointerover", onPointerOver);
    target.addEventListener("focusin", onFocusIn);

    const unbind = () => {
      target.removeEventListener("pointerdown", unlock, unlockOpts);
      target.removeEventListener("keydown", unlock, unlockOpts);
      target.removeEventListener("touchstart", unlock, unlockOpts);
      target.removeEventListener("click", onClick);
      target.removeEventListener("pointerover", onPointerOver);
      target.removeEventListener("focusin", onFocusIn);
      boundRoots.delete(target);
      cleanups.delete(target);
    };

    cleanups.set(target, unbind);
    return unbind;
  }

  return {
    presets: TONO_PRESETS,
    play,
    setMuted,
    isMuted,
    subscribe,
    bindDom,
  };
}

const defaultTono = createTono();

export const play: TonoInstance["play"] = (preset, opts) =>
  defaultTono.play(preset, opts);
export const setMuted: TonoInstance["setMuted"] = (muted) =>
  defaultTono.setMuted(muted);
export const isMuted: TonoInstance["isMuted"] = () => defaultTono.isMuted();
export const subscribe: TonoInstance["subscribe"] = (listener) =>
  defaultTono.subscribe(listener);
export const bindDom: TonoInstance["bindDom"] = (root) =>
  defaultTono.bindDom(root);
