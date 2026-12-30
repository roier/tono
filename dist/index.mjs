// src/engine.ts
var PACK_PROFILES = {
  editorial: [1, 1, 1],
  mechanical: [1.25, 0.58, 1.15, "triangle"],
  minimal: [0.88, 0.72, 0.55, "sine"]
};
var PRESET_RECIPES = {
  "hover-tick": [{ f0: 820, f1: 620, d: 0.028, g: 0.022, t: "triangle" }],
  "stage-drop": [
    { f0: 190, f1: 95, d: 0.09, g: 0.05, t: "triangle" },
    { f0: 540, f1: 760, d: 0.12, g: 0.032, w: 0.045 }
  ],
  switch: [{ f0: 587, f1: 740, d: 0.065, g: 0.032 }],
  "zoom-in": [{ f0: 440, f1: 660, d: 0.11, g: 0.042 }],
  "zoom-out": [{ f0: 520, f1: 330, d: 0.095, g: 0.036 }],
  confirm: [
    { f0: 523.25, f1: 523.25, d: 0.24, g: 0.026 },
    { f0: 659.25, f1: 659.25, d: 0.24, g: 0.024, w: 0.055 },
    { f0: 783.99, f1: 783.99, d: 0.28, g: 0.024, w: 0.11 }
  ],
  error: [
    { f0: 240, f1: 165, d: 0.075, g: 0.038, t: "triangle" },
    { f0: 185, f1: 130, d: 0.09, g: 0.032, t: "triangle", w: 0.085 }
  ],
  tap: [
    { f0: 320, f1: 180, d: 0.038, g: 0.035, t: "triangle" },
    { f0: 140, f1: 90, d: 0.045, g: 0.024 }
  ]
};
var ENGINE_PRESETS = Object.freeze(Object.keys(PRESET_RECIPES));
var PRESET_SET = new Set(ENGINE_PRESETS);
var ATTR_SELECTOR = "[tono],[data-tono]";
var TOGGLE_SELECTOR = "[tono-toggle],[data-tono-toggle]";
function parseAttr(raw, extra) {
  const map = {};
  if (!raw)
    return map;
  for (const token of raw.trim().toLowerCase().split(/[\s,;]+/)) {
    const colonIdx = token.indexOf(":");
    const ev = colonIdx > 0 ? token.slice(0, colonIdx) : "";
    const preset = token.slice(colonIdx + 1);
    if (!preset || !PRESET_SET.has(preset) && !extra?.has(preset))
      continue;
    if (colonIdx !== -1) {
      if (ev === "hover" || ev === "click" || ev === "focus")
        map[ev] = preset;
    } else {
      map[preset === "hover-tick" ? "hover" : "click"] = preset;
    }
  }
  return map;
}
function readAttr(el, name) {
  return el.getAttribute(name) ?? el.getAttribute("data-" + name);
}
function parseModifiers(rawVolume, rawPitch) {
  const mods = {};
  const set = (key, raw, min, max) => {
    const s = raw?.trim();
    const n = s ? +s : NaN;
    if (n >= min && n <= max)
      mods[key] = n;
  };
  set("volume", rawVolume, 0, 2);
  set("pitch", rawPitch, 0.25, 4);
  return mods;
}
var G = globalThis;
function matchQuery(query) {
  try {
    return G.matchMedia?.(query).matches ?? false;
  } catch {
    return false;
  }
}
function store(key, val) {
  if (!key)
    return null;
  try {
    const ls = G.localStorage;
    if (val !== undefined) {
      ls?.setItem(key, val);
      return null;
    }
    const raw = ls?.getItem(key);
    return raw === "true" || raw === "1" ? true : raw === "false" || raw === "0" ? false : null;
  } catch {
    return null;
  }
}
function callCtx(ctx, method) {
  try {
    ctx[method]?.()?.catch?.(() => {});
  } catch {}
}
function closestEl(target, selector) {
  return target?.closest?.(selector) ?? null;
}
function closestAttr(target) {
  return closestEl(target, ATTR_SELECTOR);
}
function scheduleSynth(ctx, spec, volume, pitch0, pitch1, attack, d, pack, filterNode) {
  const [pm, dm, gm, wave] = pack;
  const now = ctx.currentTime + (spec.w || 0) * dm;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = Math.max(0.0002, spec.g * gm * volume);
  const f0 = Math.max(20, spec.f0 * pm * pitch0);
  const f1 = Math.max(20, spec.f1 * pm * pitch1);
  osc.type = wave || spec.t || "sine";
  osc.frequency.setValueAtTime(f0, now);
  if (f0 !== f1)
    osc.frequency.exponentialRampToValueAtTime(f1, now + d);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + d);
  osc.connect(gain);
  gain.connect(filterNode ?? ctx.destination);
  filterNode?.connect(ctx.destination);
  osc.onended = () => {
    try {
      for (const n of [osc, gain, filterNode])
        n?.disconnect();
    } catch {}
  };
  osc.start(now);
  osc.stop(now + d + 0.012);
}
function createTonoEngine(config = {}, schedule) {
  const storageKey = config.storageKey ?? "tono:muted";
  const respectReducedMotion = config.respectReducedMotion ?? true;
  const ignoreTouchHover = config.ignoreTouchHover ?? true;
  const baseVolume = config.volume ?? 1;
  const hoverThrottleMs = config.hoverThrottleMs ?? 65;
  const pack = PACK_PROFILES[config.pack?.trim().toLowerCase() || "editorial"] || PACK_PROFILES.editorial;
  let muted = config.muted ?? store(storageKey) ?? false;
  let audioCtx = null;
  let lastHoverAt = -Infinity;
  const boundRoots = new Set;
  const cleanups = new Map;
  const listeners = new Set;
  const customPresets = new Map;
  function resumeCtx(ctx) {
    const state = ctx.state;
    if (state === "suspended" || state === "interrupted") {
      callCtx(ctx, "resume");
    }
  }
  function ensureCtx() {
    const Ctor = G.AudioContext || G.webkitAudioContext;
    if (!Ctor)
      return null;
    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new Ctor;
    }
    resumeCtx(audioCtx);
    return audioCtx;
  }
  function syncToggleUI(scope) {
    const doc = G.document;
    const roots = scope ? [scope] : boundRoots.size ? [...boundRoots] : doc ? [doc] : [];
    const val = String(muted);
    for (const root of roots) {
      for (const el of root.querySelectorAll?.(TOGGLE_SELECTOR) ?? []) {
        el.setAttribute("aria-pressed", val);
        el.setAttribute("data-tono-muted", val);
      }
    }
    doc?.documentElement?.setAttribute("data-tono-muted", val);
  }
  function isMuted() {
    return muted;
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  function registerPreset(name, tones) {
    const key = name.trim().toLowerCase();
    if (key && tones.length > 0)
      customPresets.set(key, tones.slice());
  }
  function setMuted(next) {
    const prev = muted;
    muted = !!next;
    store(storageKey, String(muted));
    syncToggleUI();
    if (muted !== prev) {
      for (const listener of listeners)
        listener(muted);
    }
    return muted;
  }
  function play(preset, opts = {}) {
    const key = preset.toLowerCase();
    const recipe = customPresets.get(key) ?? (PRESET_SET.has(key) ? PRESET_RECIPES[key] : undefined);
    if (!recipe)
      return false;
    if (!opts.force && (muted || respectReducedMotion && matchQuery("(prefers-reduced-motion: reduce)"))) {
      return false;
    }
    if (key === "hover-tick" && !opts.force) {
      const now = (G.performance ?? Date).now();
      if (now - lastHoverAt < hoverThrottleMs)
        return false;
      lastHoverAt = now;
    }
    const ctx = ensureCtx();
    if (!ctx)
      return false;
    const volume = (opts.volume ?? 1) * baseVolume;
    if (volume <= 0)
      return false;
    for (const tone of recipe)
      schedule(ctx, tone, volume, opts, pack);
    return true;
  }
  function triggerEl(el, ev) {
    const preset = el && parseAttr(readAttr(el, "tono"), customPresets)[ev];
    if (!preset)
      return;
    play(preset, parseModifiers(readAttr(el, "tono-volume"), readAttr(el, "tono-pitch")));
  }
  function bindDom(root) {
    const target = root ?? G.document;
    if (!target)
      return () => {};
    const existing = cleanups.get(target);
    if (existing)
      return existing;
    boundRoots.add(target);
    syncToggleUI(target);
    const unlock = () => {
      if (!muted)
        ensureCtx();
    };
    const onClick = (ev) => {
      const toggleEl = closestEl(ev.target, TOGGLE_SELECTOR);
      if (toggleEl) {
        if (!setMuted(!muted) && !toggleEl.matches(ATTR_SELECTOR)) {
          play("switch");
        }
        return;
      }
      triggerEl(closestAttr(ev.target), "click");
    };
    const onPointerOver = (ev) => {
      const pe = ev;
      const pt = pe.pointerType;
      if (ignoreTouchHover && (pt === "touch" || pt !== "mouse" && pt !== "pen" && matchQuery("(pointer: coarse)"))) {
        return;
      }
      const el = closestAttr(pe.target);
      if (!el || closestAttr(pe.relatedTarget) === el)
        return;
      triggerEl(el, "hover");
    };
    const onFocusIn = (ev) => {
      triggerEl(closestAttr(ev.target), "focus");
    };
    const visDoc = "visibilityState" in target ? target : target.ownerDocument ?? G.document;
    const onVisibilityChange = () => {
      if (!audioCtx || !visDoc)
        return;
      if (visDoc.visibilityState === "hidden") {
        if (audioCtx.state === "running")
          callCtx(audioCtx, "suspend");
      } else if (!muted) {
        resumeCtx(audioCtx);
      }
    };
    const unlockOpts = { capture: true, passive: true };
    const bind = (add) => {
      const m = add ? "addEventListener" : "removeEventListener";
      for (const k of ["pointerdown", "keydown", "touchstart"]) {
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
    bindDom
  };
}

// src/index.ts
var TONO_PRESETS = ENGINE_PRESETS;
function parseTonoAttr(raw) {
  return parseAttr(raw);
}
function parseTonoModifiers(rawVolume, rawPitch) {
  return parseModifiers(rawVolume, rawPitch);
}
function isFin(n) {
  return typeof n === "number" && Number.isFinite(n);
}
function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
function scheduleDspTone(ctx, spec, volume, opts, pack) {
  const dm = pack[1];
  const rawA = opts.attack ?? spec.attack;
  const rawD = opts.decay ?? spec.decay;
  const decay = isFin(rawD) && rawD >= 0 ? Math.max(0.005, rawD) : undefined;
  const baseD = Math.max(0.012, spec.d * dm);
  const attack = isFin(rawA) && rawA >= 0 ? Math.max(0.001, rawA) : Math.min(0.012, (decay ?? baseD) * 0.25);
  const d = decay !== undefined ? Math.max(0.012, attack + decay) : Math.max(baseD, attack + 0.005);
  const p0 = isFin(opts.pitch) && opts.pitch > 0 ? opts.pitch : 1;
  const p1 = isFin(opts.pitchEnd) && opts.pitchEnd > 0 ? opts.pitchEnd : p0;
  const flt = spec.filter && opts.filter ? { ...spec.filter, ...opts.filter } : opts.filter ?? spec.filter;
  let biquad;
  if (flt && typeof ctx.createBiquadFilter === "function") {
    const now = ctx.currentTime + (spec.w || 0) * dm;
    biquad = ctx.createBiquadFilter();
    if (flt.type)
      biquad.type = flt.type;
    if (isFin(flt.frequency)) {
      biquad.frequency.setValueAtTime(clamp(flt.frequency, 20, 20000), now);
    }
    if (isFin(flt.Q)) {
      biquad.Q.setValueAtTime(clamp(flt.Q, 0.0001, 1000), now);
    }
    if (isFin(flt.gain)) {
      biquad.gain.setValueAtTime(flt.gain, now);
    }
  }
  scheduleSynth(ctx, spec, volume, p0, p1, attack, d, pack, biquad);
}
function createTono(config = {}) {
  return createTonoEngine(config, scheduleDspTone);
}
var defaultTono;
function getDefault() {
  return defaultTono ??= createTono();
}
var play = (preset, opts) => getDefault().play(preset, opts);
var registerPreset = (name, tones) => getDefault().registerPreset(name, tones);
var setMuted = (muted) => getDefault().setMuted(muted);
var isMuted = () => getDefault().isMuted();
var subscribe = (listener) => getDefault().subscribe(listener);
var bindDom = (root) => getDefault().bindDom(root);
export {
  TONO_PRESETS,
  bindDom,
  createTono,
  isMuted,
  parseTonoAttr,
  parseTonoModifiers,
  play,
  registerPreset,
  setMuted,
  subscribe
};
