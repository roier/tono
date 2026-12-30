import type {
  TonoAttrModifiers,
  TonoConfig,
  TonoEvent,
  TonoInstance,
  TonoPack,
  TonoPlayOptions,
  TonoPreset,
  TonoToneSpec,
} from "./index.js";

export type PackProfile = readonly [number, number, number, OscillatorType?];

export type TonoScheduler = (
  ctx: AudioContext,
  spec: TonoToneSpec,
  volume: number,
  opts: TonoPlayOptions,
  pack: PackProfile,
) => void;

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

export const ENGINE_PRESETS: readonly TonoPreset[] = Object.freeze(
  Object.keys(PRESET_RECIPES) as TonoPreset[],
);

const PRESET_SET = new Set<string>(ENGINE_PRESETS);
const ATTR_SELECTOR = "[tono],[data-tono]";
const TOGGLE_SELECTOR = "[tono-toggle],[data-tono-toggle]";

export function parseAttr(
  raw: string | null | undefined,
  extra?: ReadonlyMap<string, readonly TonoToneSpec[]>,
): Partial<Record<TonoEvent, string>> {
  const map: Partial<Record<TonoEvent, string>> = {};
  if (!raw) return map;
  for (const token of raw.trim().toLowerCase().split(/[\s,;]+/)) {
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

function readAttr(el: Element, name: string): string | null {
  return el.getAttribute(name) ?? el.getAttribute("data-" + name);
}

export function parseModifiers(
  rawVolume?: string | null,
  rawPitch?: string | null,
): TonoAttrModifiers {
  const mods: TonoAttrModifiers = {};
  const set = (
    key: keyof TonoAttrModifiers,
    raw: string | null | undefined,
    min: number,
    max: number,
  ) => {
    const s = raw?.trim();
    const n = s ? +s : NaN;
    if (n >= min && n <= max) mods[key] = n;
  };
  set("volume", rawVolume, 0, 2);
  set("pitch", rawPitch, 0.25, 4);
  return mods;
}

const G = globalThis;

function matchQuery(query: string): boolean {
  try {
    return G.matchMedia?.(query).matches ?? false;
  } catch {
    return false;
  }
}

function store(key: string | false, val?: string): boolean | null {
  if (!key) return null;
  try {
    const ls = G.localStorage;
    if (val !== undefined) {
      ls?.setItem(key, val);
      return null;
    }
    const raw = ls?.getItem(key);
    return raw === "true" || raw === "1"
      ? true
      : raw === "false" || raw === "0"
        ? false
        : null;
  } catch {
    // Ignore storage access errors in restricted frames
    return null;
  }
}

function callCtx(ctx: AudioContext, method: "resume" | "suspend"): void {
  try {
    ctx[method]?.()?.catch?.(() => {});
  } catch {
    // Ignore audio state errors prior to gesture
  }
}

function closestEl(target: EventTarget | null, selector: string): Element | null {
  return (target as Element | null)?.closest?.(selector) ?? null;
}

function closestAttr(target: EventTarget | null): Element | null {
  return closestEl(target, ATTR_SELECTOR);
}

export function scheduleSynth(
  ctx: AudioContext,
  spec: TonoToneSpec,
  volume: number,
  pitch0: number,
  pitch1: number,
  attack: number,
  d: number,
  pack: PackProfile,
  filterNode?: BiquadFilterNode,
): void {
  const [pm, dm, gm, wave] = pack;
  const now = ctx.currentTime + (spec.w || 0) * dm;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = Math.max(0.0002, spec.g * gm * volume);
  const f0 = Math.max(20, spec.f0 * pm * pitch0);
  const f1 = Math.max(20, spec.f1 * pm * pitch1);

  osc.type = wave || spec.t || "sine";
  osc.frequency.setValueAtTime(f0, now);
  if (f0 !== f1) osc.frequency.exponentialRampToValueAtTime(f1, now + d);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + d);

  osc.connect(gain);
  gain.connect(filterNode ?? ctx.destination);
  filterNode?.connect(ctx.destination);
  osc.onended = () => {
    try {
      for (const n of [osc, gain, filterNode]) n?.disconnect();
    } catch {
      // Ignore already-disconnected nodes
    }
  };
  osc.start(now);
  osc.stop(now + d + 0.012);
}

export function createTonoEngine(
  config: TonoConfig = {},
  schedule: TonoScheduler,
): TonoInstance {
  const storageKey = config.storageKey ?? "tono:muted";
  const respectReducedMotion = config.respectReducedMotion ?? true;
  const ignoreTouchHover = config.ignoreTouchHover ?? true;
  const baseVolume = config.volume ?? 1;
  const hoverThrottleMs = config.hoverThrottleMs ?? 65;
  const pack: PackProfile =
    PACK_PROFILES[
      (config.pack?.trim().toLowerCase() || "editorial") as TonoPack
    ] || PACK_PROFILES.editorial;

  let muted = config.muted ?? store(storageKey) ?? false;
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
    const Ctor = (
      G as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      }
    ).AudioContext ||
      (
        G as unknown as {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx || (audioCtx.state as string) === "closed") {
      audioCtx = new Ctor();
    }
    resumeCtx(audioCtx);
    return audioCtx;
  }

  function syncToggleUI(scope?: Document | Element): void {
    const doc = G.document;
    const roots = scope
      ? [scope]
      : boundRoots.size
        ? [...boundRoots]
        : doc
          ? [doc]
          : [];
    const val = String(muted);
    for (const root of roots) {
      for (const el of (root as Partial<Document>).querySelectorAll?.(
        TOGGLE_SELECTOR,
      ) ?? []) {
        el.setAttribute("aria-pressed", val);
        el.setAttribute("data-tono-muted", val);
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
    store(storageKey, String(muted));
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
      const now = (G.performance ?? Date).now();
      if (now - lastHoverAt < hoverThrottleMs) return false;
      lastHoverAt = now;
    }

    const ctx = ensureCtx();
    if (!ctx) return false;

    const volume = (opts.volume ?? 1) * baseVolume;
    if (volume <= 0) return false;

    for (const tone of recipe) schedule(ctx, tone, volume, opts, pack);
    return true;
  }

  function triggerEl(el: Element | null, ev: TonoEvent): void {
    const preset = el && parseAttr(readAttr(el, "tono"), customPresets)[ev];
    if (!preset) return;
    play(
      preset,
      parseModifiers(
        readAttr(el, "tono-volume"),
        readAttr(el, "tono-pitch"),
      ),
    );
  }

  function bindDom(root?: Document | Element): () => void {
    const target = root ?? G.document;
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

    const visDoc =
      "visibilityState" in target ? target : (target.ownerDocument ?? G.document);

    const onVisibilityChange = () => {
      if (!audioCtx || !visDoc) return;
      if (visDoc.visibilityState === "hidden") {
        if (audioCtx.state === "running") callCtx(audioCtx, "suspend");
      } else if (!muted) {
        resumeCtx(audioCtx);
      }
    };

    const unlockOpts: AddEventListenerOptions = { capture: true, passive: true };
    const bind = (add: boolean) => {
      const m = add ? "addEventListener" : "removeEventListener";
      for (const k of ["pointerdown", "keydown", "touchstart"] as const) {
        target[m](k, unlock, unlockOpts);
      }
      target[m]("click", onClick);
      target[m]("pointerover", onPointerOver);
      target[m]("focusin", onFocusIn);
      if (visDoc && "addEventListener" in visDoc) {
        visDoc[m]("visibilitychange", onVisibilityChange);
      }
    };
    bind(true);

    const unbind = () => {
      bind(false);
      boundRoots.delete(target);
      cleanups.delete(target);
    };

    cleanups.set(target, unbind);
    return unbind;
  }

  return {
    presets: ENGINE_PRESETS,
    play,
    registerPreset,
    setMuted,
    isMuted,
    subscribe,
    bindDom,
  };
}
