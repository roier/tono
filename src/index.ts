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

export type TonoPack = "editorial" | "mechanical" | "minimal";

export type TonoEvent = "hover" | "click" | "focus";

export interface TonoToneSpec {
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

export interface TonoPlayOptions {
  /** Gain multiplier (default 1) */
  volume?: number;
  /** Frequency multiplier (default 1) */
  pitch?: number;
  /** Play even if muted or prefers-reduced-motion is enabled */
  force?: boolean;
}

export interface TonoAttrModifiers {
  /** Validated element volume multiplier in [0, 2] */
  volume?: number;
  /** Validated element pitch multiplier in [0.25, 4] */
  pitch?: number;
}

export interface TonoConfig {
  /** Initial mute state (overrides localStorage if explicitly set) */
  muted?: boolean;
  /** Global gain multiplier (default 1) */
  volume?: number;
  /** Acoustic sound pack profile (default "editorial") */
  pack?: TonoPack;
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
  play(preset: TonoPreset | (string & {}), opts?: TonoPlayOptions): boolean;
  registerPreset(name: string, tones: readonly TonoToneSpec[]): void;
  setMuted(muted: boolean): boolean;
  isMuted(): boolean;
  subscribe(listener: (muted: boolean) => void): () => void;
  bindDom(root?: Document | Element): () => void;
}

type PackProfile = readonly [number, number, number, OscillatorType?];

const PACK_PROFILES: Record<TonoPack, PackProfile> = {
  editorial: [1, 1, 1],
  mechanical: [1.25, 0.58, 1.15, "triangle"],
  minimal: [0.88, 0.72, 0.55, "sine"],
};

const PRESET_RECIPES: Record<TonoPreset, readonly TonoToneSpec[]> = {
  "hover-tick": [{ f0: 820, f1: 620, d: 0.028, g: 0.022, t: "triangle" }],
  "stage-drop": [
    { f0: 190, f1: 95, d: 0.09, g: 0.05, t: "triangle" },
    { f0: 540, f1: 760, d: 0.12, g: 0.032, w: 0.045 },
  ],
  switch: [{ f0: 587, f1: 740, d: 0.065, g: 0.032 }],
  "zoom-in": [{ f0: 440, f1: 660, d: 0.11, g: 0.042 }],
  "zoom-out": [{ f0: 520, f1: 330, d: 0.095, g: 0.036 }],
  confirm: [
    { f0: 523.25, f1: 523.25, d: 0.24, g: 0.026 },
    { f0: 659.25, f1: 659.25, d: 0.24, g: 0.024, w: 0.055 },
    { f0: 783.99, f1: 783.99, d: 0.28, g: 0.024, w: 0.11 },
  ],
  error: [
    { f0: 240, f1: 165, d: 0.075, g: 0.038, t: "triangle" },
    { f0: 185, f1: 130, d: 0.09, g: 0.032, t: "triangle", w: 0.085 },
  ],
  tap: [
    { f0: 320, f1: 180, d: 0.038, g: 0.035, t: "triangle" },
    { f0: 140, f1: 90, d: 0.045, g: 0.024 },
  ],
};

export const TONO_PRESETS: readonly TonoPreset[] = Object.freeze(
  Object.keys(PRESET_RECIPES) as TonoPreset[],
);

const PRESET_SET = new Set<string>(TONO_PRESETS);
const ATTR_SELECTOR = "[tono],[data-tono]";
const TOGGLE_SELECTOR = "[tono-toggle],[data-tono-toggle]";

function parseAttr(
  raw: string | null | undefined,
  extra?: ReadonlyMap<string, readonly TonoToneSpec[]>,
): Partial<Record<TonoEvent, string>> {
  const map: Partial<Record<TonoEvent, string>> = {};
  if (!raw) return map;
  for (const rawTok of raw.trim().split(/[\s,;]+/)) {
    const token = rawTok.toLowerCase();
    const colonIdx = token.indexOf(":");
    const ev = colonIdx > 0 ? token.slice(0, colonIdx) : "";
    const preset = token.slice(colonIdx + 1);
    if (!preset || (!PRESET_SET.has(preset) && !extra?.has(preset))) continue;
    if (colonIdx !== -1) {
      if (ev === "hover" || ev === "click" || ev === "focus") map[ev] = preset;
    } else {
      map[preset === "hover-tick" ? "hover" : "click"] = preset;
    }
  }
  return map;
}

export function parseTonoAttr(
  raw: string | null | undefined,
): Partial<Record<TonoEvent, TonoPreset>> {
  return parseAttr(raw) as Partial<Record<TonoEvent, TonoPreset>>;
}

function parseBoundNum(
  raw: string | null | undefined,
  min: number,
  max: number,
): number | undefined {
  const s = raw?.trim();
  if (!s) return undefined;
  const n = +s;
  return n >= min && n <= max ? n : undefined;
}

function readAttr(el: Element, name: string): string | null {
  return el.getAttribute(name) ?? el.getAttribute("data-" + name);
}

export function parseTonoModifiers(
  rawVolume?: string | null,
  rawPitch?: string | null,
): TonoAttrModifiers {
  const mods: TonoAttrModifiers = {};
  const volume = parseBoundNum(rawVolume, 0, 2);
  const pitch = parseBoundNum(rawPitch, 0.25, 4);
  if (volume !== undefined) mods.volume = volume;
  if (pitch !== undefined) mods.pitch = pitch;
  return mods;
}

function getDoc(): Document | null {
  return typeof document !== "undefined" ? document : null;
}

function matchQuery(query: string): boolean {
  try {
    return globalThis.matchMedia?.(query).matches ?? false;
  } catch {
    return false;
  }
}

function readStorage(key: string | false): boolean | null {
  if (!key) return null;
  try {
    const val = globalThis.localStorage?.getItem(key);
    if (val === "true" || val === "1") return true;
    if (val === "false" || val === "0") return false;
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

function callCtx(ctx: AudioContext, method: "resume" | "suspend"): void {
  try {
    ctx[method]?.()?.catch?.(() => {});
  } catch {
    // Ignore audio state errors prior to gesture
  }
}

function closestEl(target: EventTarget | null, selector: string): Element | null {
  const el = target as Element | null;
  return el && typeof el.closest === "function" ? el.closest(selector) : null;
}

function closestAttr(target: EventTarget | null): Element | null {
  return closestEl(target, ATTR_SELECTOR);
}

function scheduleTone(
  ctx: AudioContext,
  spec: TonoToneSpec,
  volume: number,
  pitch: number,
  pack: PackProfile,
): void {
  const [pm, dm, gm, wave] = pack;
  const d = Math.max(0.012, spec.d * dm);
  const now = ctx.currentTime + (spec.w || 0) * dm;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = Math.max(0.0002, spec.g * gm * volume);
  const f0 = Math.max(20, spec.f0 * pm * pitch);
  const f1 = Math.max(20, spec.f1 * pm * pitch);

  osc.type = wave || spec.t || "sine";
  osc.frequency.setValueAtTime(f0, now);
  if (f0 !== f1) osc.frequency.exponentialRampToValueAtTime(f1, now + d);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.012, d * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + d);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // Ignore already-disconnected nodes
    }
  };
  osc.start(now);
  osc.stop(now + d + 0.012);
}

export function createTono(config: TonoConfig = {}): TonoInstance {
  const storageKey =
    config.storageKey === undefined ? "tono:muted" : config.storageKey;
  const respectReducedMotion = config.respectReducedMotion !== false;
  const ignoreTouchHover = config.ignoreTouchHover !== false;
  const baseVolume = config.volume ?? 1;
  const hoverThrottleMs = config.hoverThrottleMs ?? 65;
  const packKey = config.pack?.trim().toLowerCase() as TonoPack | undefined;
  const pack: PackProfile =
    (packKey && PACK_PROFILES[packKey]) || PACK_PROFILES.editorial;

  const stored = readStorage(storageKey);
  let muted = config.muted ?? stored ?? false;
  let audioCtx: AudioContext | null = null;
  let lastHoverAt = -Infinity;
  const boundRoots = new Set<Document | Element>();
  const cleanups = new Map<Document | Element, () => void>();
  const listeners = new Set<(muted: boolean) => void>();
  const customPresets = new Map<string, readonly TonoToneSpec[]>();

  function resumeCtx(ctx: AudioContext): void {
    const state = ctx.state as string;
    if (state === "suspended" || state === "interrupted") {
      callCtx(ctx, "resume");
    }
  }

  function ensureCtx(): AudioContext | null {
    const g = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = g.AudioContext || g.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx || (audioCtx.state as string) === "closed") {
      audioCtx = new Ctor();
    }
    resumeCtx(audioCtx);
    return audioCtx;
  }

  function syncToggleUI(scope?: Document | Element): void {
    const doc = getDoc();
    const roots = scope
      ? [scope]
      : boundRoots.size > 0
        ? [...boundRoots]
        : doc
          ? [doc]
          : [];
    const val = String(muted);
    for (const root of roots) {
      if ("querySelectorAll" in root) {
        for (const el of root.querySelectorAll(TOGGLE_SELECTOR)) {
          el.setAttribute("aria-pressed", val);
          el.setAttribute("data-tono-muted", val);
        }
      }
    }
    doc?.documentElement?.setAttribute("data-tono-muted", val);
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

  function registerPreset(name: string, tones: readonly TonoToneSpec[]): void {
    const key = name.trim().toLowerCase();
    if (key && tones.length > 0) customPresets.set(key, tones.slice());
  }

  function setMuted(next: boolean): boolean {
    const prev = muted;
    muted = !!next;
    if (storageKey) {
      try {
        globalThis.localStorage?.setItem(storageKey, String(muted));
      } catch {
        // Ignore storage access errors
      }
    }
    syncToggleUI();
    if (muted !== prev) {
      for (const listener of listeners) listener(muted);
    }
    return muted;
  }

  function play(
    preset: TonoPreset | (string & {}),
    opts: TonoPlayOptions = {},
  ): boolean {
    const key = preset.toLowerCase();
    const recipe =
      customPresets.get(key) ??
      (PRESET_SET.has(key) ? PRESET_RECIPES[key as TonoPreset] : undefined);
    if (!recipe) return false;
    if (
      !opts.force &&
      (muted ||
        (respectReducedMotion && matchQuery("(prefers-reduced-motion: reduce)")))
    ) {
      return false;
    }

    if (key === "hover-tick" && !opts.force) {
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

    for (const tone of recipe) scheduleTone(ctx, tone, volume, pitch, pack);
    return true;
  }

  function triggerEl(el: Element | null, ev: TonoEvent): void {
    const preset = el && parseAttr(readAttr(el, "tono"), customPresets)[ev];
    if (!preset) return;
    play(
      preset,
      parseTonoModifiers(
        readAttr(el, "tono-volume"),
        readAttr(el, "tono-pitch"),
      ),
    );
  }

  function bindDom(root?: Document | Element): () => void {
    const target = root ?? getDoc();
    if (!target) return () => {};

    const existing = cleanups.get(target);
    if (existing) return existing;

    boundRoots.add(target);
    syncToggleUI(target);

    const unlock = () => {
      if (!muted) ensureCtx();
    };

    const onClick = (ev: Event) => {
      const toggleEl = closestEl(ev.target, TOGGLE_SELECTOR);
      if (toggleEl) {
        if (!setMuted(!muted) && !toggleEl.matches(ATTR_SELECTOR)) {
          play("switch");
        }
        return;
      }
      triggerEl(closestAttr(ev.target), "click");
    };

    const onPointerOver = (ev: Event) => {
      const pe = ev as PointerEvent;
      const pt = pe.pointerType;
      if (
        ignoreTouchHover &&
        (pt === "touch" ||
          (pt !== "mouse" &&
            pt !== "pen" &&
            matchQuery("(pointer: coarse)")))
      ) {
        return;
      }
      const el = closestAttr(pe.target);
      if (!el || closestAttr(pe.relatedTarget) === el) return;
      triggerEl(el, "hover");
    };

    const onFocusIn = (ev: Event) => {
      triggerEl(closestAttr(ev.target), "focus");
    };

    const visDoc: Document | null =
      "visibilityState" in target ? target : (target.ownerDocument ?? getDoc());

    const onVisibilityChange = () => {
      if (!audioCtx || !visDoc) return;
      if (visDoc.visibilityState === "hidden") {
        if (audioCtx.state === "running") callCtx(audioCtx, "suspend");
      } else if (!muted) {
        resumeCtx(audioCtx);
      }
    };

    const unlockOpts: AddEventListenerOptions = { capture: true, passive: true };
    const bindings: Array<
      [EventTarget, string, EventListener, AddEventListenerOptions?]
    > = [
      [target, "pointerdown", unlock, unlockOpts],
      [target, "keydown", unlock, unlockOpts],
      [target, "touchstart", unlock, unlockOpts],
      [target, "click", onClick],
      [target, "pointerover", onPointerOver],
      [target, "focusin", onFocusIn],
    ];
    if (visDoc && typeof visDoc.addEventListener === "function") {
      bindings.push([visDoc, "visibilitychange", onVisibilityChange]);
    }
    for (const [t, k, fn, o] of bindings) t.addEventListener(k, fn, o);

    const unbind = () => {
      for (const [t, k, fn, o] of bindings) t.removeEventListener(k, fn, o);
      boundRoots.delete(target);
      cleanups.delete(target);
    };

    cleanups.set(target, unbind);
    return unbind;
  }

  return {
    presets: TONO_PRESETS,
    play,
    registerPreset,
    setMuted,
    isMuted,
    subscribe,
    bindDom,
  };
}

let defaultTono: TonoInstance | undefined;
function getDefault(): TonoInstance {
  return (defaultTono ??= createTono());
}

export const play: TonoInstance["play"] = (preset, opts) =>
  getDefault().play(preset, opts);
export const registerPreset: TonoInstance["registerPreset"] = (name, tones) =>
  getDefault().registerPreset(name, tones);
export const setMuted: TonoInstance["setMuted"] = (muted) =>
  getDefault().setMuted(muted);
export const isMuted: TonoInstance["isMuted"] = () => getDefault().isMuted();
export const subscribe: TonoInstance["subscribe"] = (listener) =>
  getDefault().subscribe(listener);
export const bindDom: TonoInstance["bindDom"] = (root) =>
  getDefault().bindDom(root);
