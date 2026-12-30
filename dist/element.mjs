import { play as defaultPlay, parseTonoModifiers } from "./index.mjs";
function isTouchHover(ev) {
  const pe = ev;
  if (pe.pointerType === "touch")
    return true;
  if (pe.pointerType === "mouse" || pe.pointerType === "pen")
    return false;
  try {
    return globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
  } catch {
    return false;
  }
}
function parseElementString(raw, forcedEvent) {
  const map = {};
  const trimmed = raw.trim();
  if (!trimmed)
    return map;
  for (const token of trimmed.split(/[\s,;]+/)) {
    const colonIdx = token.indexOf(":");
    const ev = colonIdx > 0 ? token.slice(0, colonIdx).toLowerCase() : "";
    const preset = (colonIdx !== -1 ? token.slice(colonIdx + 1) : token).toLowerCase();
    if (!preset)
      continue;
    if (colonIdx !== -1) {
      if (ev === "hover" || ev === "click" || ev === "focus")
        map[ev] = preset;
    } else {
      map[forcedEvent ?? (preset === "hover-tick" ? "hover" : "click")] = preset;
    }
  }
  return map;
}
function buildPlayOptions(opts) {
  const playOpts = {};
  let hasOpts = false;
  if (opts.volume !== undefined) {
    playOpts.volume = opts.volume;
    hasOpts = true;
  }
  if (opts.pitch !== undefined) {
    playOpts.pitch = opts.pitch;
    hasOpts = true;
  }
  if (opts.pitchEnd !== undefined) {
    playOpts.pitchEnd = opts.pitchEnd;
    hasOpts = true;
  }
  if (opts.attack !== undefined) {
    playOpts.attack = opts.attack;
    hasOpts = true;
  }
  if (opts.decay !== undefined) {
    playOpts.decay = opts.decay;
    hasOpts = true;
  }
  if (opts.filter !== undefined) {
    playOpts.filter = opts.filter;
    hasOpts = true;
  }
  if (opts.force !== undefined) {
    playOpts.force = opts.force;
    hasOpts = true;
  }
  return hasOpts ? playOpts : undefined;
}
function resolveBinding(value, forcedEvent) {
  if (value === false || value == null || value === "") {
    return { events: {}, playOpts: undefined, instance: undefined };
  }
  if (typeof value === "string") {
    return {
      events: parseElementString(value, forcedEvent),
      playOpts: undefined,
      instance: undefined
    };
  }
  const events = {};
  if (value.preset) {
    const key = value.preset.trim().toLowerCase();
    if (key) {
      const ev = value.event ?? forcedEvent ?? (key === "hover-tick" ? "hover" : "click");
      events[ev] = key;
    }
  }
  if (value.hover) {
    const key = value.hover.trim().toLowerCase();
    if (key)
      events.hover = key;
  }
  if (value.click) {
    const key = value.click.trim().toLowerCase();
    if (key)
      events.click = key;
  }
  if (value.focus) {
    const key = value.focus.trim().toLowerCase();
    if (key)
      events.focus = key;
  }
  return {
    events,
    playOpts: buildPlayOptions(value),
    instance: value.instance
  };
}
function readElementAttr(el, name) {
  return el.getAttribute(name) ?? el.getAttribute(`data-${name}`);
}
export function attachTonoElement(el, initialValue, defaultInstance, initialForcedEvent) {
  if (!el || typeof el.addEventListener !== "function") {
    return {
      update() {},
      destroy() {}
    };
  }
  const cleanups = [];
  function detach() {
    for (const fn of cleanups)
      fn();
    cleanups.length = 0;
  }
  function apply(value, forcedEvent) {
    detach();
    const { events, playOpts, instance } = resolveBinding(value, forcedEvent);
    const activeInstance = instance ?? defaultInstance;
    const trigger = (preset) => {
      const attrMods = typeof el.getAttribute === "function" ? parseTonoModifiers(readElementAttr(el, "tono-volume"), readElementAttr(el, "tono-pitch")) : undefined;
      const mergedOpts = attrMods && (attrMods.volume !== undefined || attrMods.pitch !== undefined) ? { ...attrMods, ...playOpts } : playOpts;
      if (activeInstance)
        activeInstance.play(preset, mergedOpts);
      else
        defaultPlay(preset, mergedOpts);
    };
    const listen = (type, fn) => {
      el.addEventListener(type, fn);
      cleanups.push(() => el.removeEventListener(type, fn));
    };
    if (events.click) {
      const preset = events.click;
      listen("click", () => trigger(preset));
    }
    if (events.hover) {
      const preset = events.hover;
      listen("pointerenter", (ev) => {
        if (!isTouchHover(ev))
          trigger(preset);
      });
    }
    if (events.focus) {
      const preset = events.focus;
      listen("focusin", () => trigger(preset));
    }
  }
  apply(initialValue, initialForcedEvent);
  return {
    update(nextValue, nextForcedEvent) {
      apply(nextValue, nextForcedEvent);
    },
    destroy() {
      detach();
    }
  };
}
