// src/index.ts
var PRESET_RECIPES = {
  "hover-tick": [{ f0: 820, f1: 620, d: 0.028, g: 0.022, t: "triangle" }],
  "stage-drop": [
    { f0: 190, f1: 95, d: 0.09, g: 0.05, t: "triangle" },
    { f0: 540, f1: 760, d: 0.12, g: 0.032, t: "sine", w: 0.045 }
  ],
  switch: [{ f0: 587, f1: 740, d: 0.065, g: 0.032, t: "sine" }],
  "zoom-in": [{ f0: 440, f1: 660, d: 0.11, g: 0.042, t: "sine" }],
  "zoom-out": [{ f0: 520, f1: 330, d: 0.095, g: 0.036, t: "sine" }],
  confirm: [
    { f0: 523.25, f1: 523.25, d: 0.24, g: 0.026, t: "sine", w: 0 },
    { f0: 659.25, f1: 659.25, d: 0.24, g: 0.024, t: "sine", w: 0.055 },
    { f0: 783.99, f1: 783.99, d: 0.28, g: 0.024, t: "sine", w: 0.11 }
  ],
  error: [
    { f0: 240, f1: 165, d: 0.075, g: 0.038, t: "triangle", w: 0 },
    { f0: 185, f1: 130, d: 0.09, g: 0.032, t: "triangle", w: 0.085 }
  ],
  tap: [
    { f0: 320, f1: 180, d: 0.038, g: 0.035, t: "triangle" },
    { f0: 140, f1: 90, d: 0.045, g: 0.024, t: "sine" }
  ]
};
var TONO_PRESETS = Object.freeze(Object.keys(PRESET_RECIPES));
var PRESET_SET = new Set(TONO_PRESETS);
var ATTR_SELECTOR = "[tono],[data-tono]";
var TOGGLE_SELECTOR = "[tono-toggle],[data-tono-toggle]";
function parseTonoAttr(raw) {
  const map = {};
  if (!raw)
    return map;
  const tokens = raw.trim().split(/[\s,;]+/);
  for (const token of tokens) {
    if (!token)
      continue;
    const colonIdx = token.indexOf(":");
    if (colonIdx !== -1) {
      const ev = token.slice(0, colonIdx).toLowerCase();
      const preset = token.slice(colonIdx + 1).toLowerCase();
      if ((ev === "hover" || ev === "click" || ev === "focus") && PRESET_SET.has(preset)) {
        map[ev] = preset;
      }
    } else {
      const preset = token.toLowerCase();
      if (PRESET_SET.has(preset)) {
        const ev = preset === "hover-tick" ? "hover" : "click";
        map[ev] = preset;
      }
    }
  }
  return map;
}
function getAudioCtor() {
  if (typeof globalThis === "undefined")
    return null;
  const g = globalThis;
  return g.AudioContext || g.webkitAudioContext || null;
}
function matchQuery(query) {
  if (typeof globalThis === "undefined" || typeof globalThis.matchMedia !== "function") {
    return false;
  }
  try {
    return globalThis.matchMedia(query).matches;
  } catch {
    return false;
  }
}
function prefersReducedMotion() {
  return matchQuery("(prefers-reduced-motion: reduce)");
}
function isCoarsePointer() {
  return matchQuery("(pointer: coarse)");
}
function readStorage(key) {
  if (!key || typeof globalThis === "undefined")
    return null;
  try {
    const val = globalThis.localStorage?.getItem(key);
    if (val === "true" || val === "1")
      return true;
    if (val === "false" || val === "0")
      return false;
  } catch {}
  return null;
}
function writeStorage(key, muted) {
  if (!key || typeof globalThis === "undefined")
    return;
  try {
    globalThis.localStorage?.setItem(key, muted ? "true" : "false");
  } catch {}
}
function scheduleTone(ctx, spec, volume, pitch) {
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
function createTono(config = {}) {
  const storageKey = config.storageKey === undefined ? "tono:muted" : config.storageKey;
  const respectReducedMotion = config.respectReducedMotion !== false;
  const ignoreTouchHover = config.ignoreTouchHover !== false;
  const baseVolume = config.volume ?? 1;
  const hoverThrottleMs = config.hoverThrottleMs ?? 65;
  const stored = readStorage(storageKey);
  let muted = config.muted !== undefined ? config.muted : stored !== null ? stored : false;
  let audioCtx = null;
  let lastHoverAt = -Infinity;
  const boundRoots = new Set;
  const cleanups = new Map;
  const listeners = new Set;
  function ensureCtx() {
    const Ctor = getAudioCtor();
    if (!Ctor)
      return null;
    if (!audioCtx) {
      audioCtx = new Ctor;
    }
    if (audioCtx.state === "suspended") {
      try {
        audioCtx.resume().catch(() => {});
      } catch {}
    }
    return audioCtx;
  }
  function syncToggleUI(scope) {
    const roots = scope ? [scope] : boundRoots.size > 0 ? Array.from(boundRoots) : typeof document !== "undefined" ? [document] : [];
    const val = muted ? "true" : "false";
    for (const root of roots) {
      if ("querySelectorAll" in root) {
        const toggles = root.querySelectorAll(TOGGLE_SELECTOR);
        for (let i = 0;i < toggles.length; i++) {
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
  function isMuted() {
    return muted;
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  function setMuted(next) {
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
  function play(preset, opts = {}) {
    const recipe = PRESET_RECIPES[preset];
    if (!recipe)
      return false;
    if (!opts.force) {
      if (muted)
        return false;
      if (respectReducedMotion && prefersReducedMotion())
        return false;
    }
    if (preset === "hover-tick" && !opts.force) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - lastHoverAt < hoverThrottleMs)
        return false;
      lastHoverAt = now;
    }
    const ctx = ensureCtx();
    if (!ctx)
      return false;
    const volume = (opts.volume ?? 1) * baseVolume;
    const pitch = opts.pitch ?? 1;
    if (volume <= 0)
      return false;
    for (let i = 0;i < recipe.length; i++) {
      scheduleTone(ctx, recipe[i], volume, pitch);
    }
    return true;
  }
  function getAttrSpec(el) {
    const raw = el.getAttribute("tono") ?? el.getAttribute("data-tono");
    return parseTonoAttr(raw);
  }
  function bindDom(root) {
    const target = root ?? (typeof document !== "undefined" ? document : null);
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
      const node = ev.target;
      if (!node || typeof node.closest !== "function")
        return;
      const toggleEl = node.closest(TOGGLE_SELECTOR);
      if (toggleEl) {
        const nextMuted = setMuted(!muted);
        if (!nextMuted && !toggleEl.matches(ATTR_SELECTOR)) {
          play("switch");
        }
        return;
      }
      const el = node.closest(ATTR_SELECTOR);
      if (!el)
        return;
      const spec = getAttrSpec(el);
      if (spec.click)
        play(spec.click);
    };
    const onPointerOver = (ev) => {
      const pe = ev;
      if (ignoreTouchHover && (pe.pointerType === "touch" || pe.pointerType !== "mouse" && pe.pointerType !== "pen" && isCoarsePointer())) {
        return;
      }
      const node = pe.target;
      if (!node || typeof node.closest !== "function")
        return;
      const el = node.closest(ATTR_SELECTOR);
      if (!el)
        return;
      const related = pe.relatedTarget;
      if (related && typeof related.closest === "function") {
        if (related.closest(ATTR_SELECTOR) === el)
          return;
      }
      const spec = getAttrSpec(el);
      if (spec.hover)
        play(spec.hover);
    };
    const onFocusIn = (ev) => {
      const node = ev.target;
      if (!node || typeof node.closest !== "function")
        return;
      const el = node.closest(ATTR_SELECTOR);
      if (!el)
        return;
      const spec = getAttrSpec(el);
      if (spec.focus)
        play(spec.focus);
    };
    const unlockOpts = { capture: true, passive: true };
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
    bindDom
  };
}
var defaultTono = createTono();
var play = (preset, opts) => defaultTono.play(preset, opts);
var setMuted = (muted) => defaultTono.setMuted(muted);
var isMuted = () => defaultTono.isMuted();
var subscribe = (listener) => defaultTono.subscribe(listener);
var bindDom = (root) => defaultTono.bindDom(root);
export {
  TONO_PRESETS,
  bindDom,
  createTono,
  isMuted,
  parseTonoAttr,
  play,
  setMuted,
  subscribe
};
