import { play as defaultPlay, parseTonoModifiers } from "./index.js";
import type {
  TonoEvent,
  TonoFilterOptions,
  TonoInstance,
  TonoPlayOptions,
  TonoPreset,
} from "./index.js";

export type TonoPresetName = TonoPreset | (string & {});

export interface TonoElementOptions {
  /** Preset for click event, or for `event` / `hover-tick` default when `event` is omitted */
  preset?: TonoPresetName;
  /** Target event when using `preset` shorthand */
  event?: TonoEvent;
  /** Preset played on pointerenter (suppressed on touch / coarse-pointer devices) */
  hover?: TonoPresetName;
  /** Preset played on click */
  click?: TonoPresetName;
  /** Preset played on focusin */
  focus?: TonoPresetName;
  /** Gain multiplier (default 1) */
  volume?: number;
  /** Start/overall frequency multiplier (default 1) */
  pitch?: number;
  /** End frequency multiplier for programmatic pitch sweep (default `pitch`) */
  pitchEnd?: number;
  /** Volume envelope attack duration in seconds */
  attack?: number;
  /** Volume envelope decay duration in seconds */
  decay?: number;
  /** Optional BiquadFilterNode shaping applied before destination */
  filter?: TonoFilterOptions;
  /** Play even if muted or prefers-reduced-motion is enabled */
  force?: boolean;
  /** Optional isolated TonoInstance created via createTono() */
  instance?: TonoInstance;
}

export type TonoElementBinding =
  | TonoPresetName
  | TonoElementOptions
  | false
  | null
  | undefined;

export interface AttachedTonoElement {
  update(value: TonoElementBinding, forcedEvent?: TonoEvent): void;
  destroy(): void;
}

interface ResolvedBinding {
  events: Partial<Record<TonoEvent, string>>;
  playOpts: TonoPlayOptions | undefined;
  instance: TonoInstance | undefined;
}

function isTouchHover(ev: Event): boolean {
  const pe = ev as PointerEvent;
  if (pe.pointerType === "touch") return true;
  if (pe.pointerType === "mouse" || pe.pointerType === "pen") return false;
  try {
    return globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
  } catch {
    return false;
  }
}

function parseElementString(
  raw: string,
  forcedEvent?: TonoEvent,
): Partial<Record<TonoEvent, string>> {
  const map: Partial<Record<TonoEvent, string>> = {};
  const trimmed = raw.trim();
  if (!trimmed) return map;
  for (const token of trimmed.split(/[\s,;]+/)) {
    const colonIdx = token.indexOf(":");
    const ev = colonIdx > 0 ? token.slice(0, colonIdx).toLowerCase() : "";
    const preset = (
      colonIdx !== -1 ? token.slice(colonIdx + 1) : token
    ).toLowerCase();
    if (!preset) continue;
    if (colonIdx !== -1) {
      if (ev === "hover" || ev === "click" || ev === "focus") map[ev] = preset;
    } else {
      map[forcedEvent ?? (preset === "hover-tick" ? "hover" : "click")] =
        preset;
    }
  }
  return map;
}

function buildPlayOptions(
  opts: TonoElementOptions,
): TonoPlayOptions | undefined {
  const playOpts: TonoPlayOptions = {};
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

function resolveBinding(
  value: TonoElementBinding,
  forcedEvent?: TonoEvent,
): ResolvedBinding {
  if (value === false || value == null || value === "") {
    return { events: {}, playOpts: undefined, instance: undefined };
  }
  if (typeof value === "string") {
    return {
      events: parseElementString(value, forcedEvent),
      playOpts: undefined,
      instance: undefined,
    };
  }

  const events: Partial<Record<TonoEvent, string>> = {};
  if (value.preset) {
    const key = value.preset.trim().toLowerCase();
    if (key) {
      const ev =
        value.event ?? forcedEvent ?? (key === "hover-tick" ? "hover" : "click");
      events[ev] = key;
    }
  }
  if (value.hover) {
    const key = value.hover.trim().toLowerCase();
    if (key) events.hover = key;
  }
  if (value.click) {
    const key = value.click.trim().toLowerCase();
    if (key) events.click = key;
  }
  if (value.focus) {
    const key = value.focus.trim().toLowerCase();
    if (key) events.focus = key;
  }

  return {
    events,
    playOpts: buildPlayOptions(value),
    instance: value.instance,
  };
}

function readElementAttr(el: Element, name: string): string | null {
  return el.getAttribute(name) ?? el.getAttribute(`data-${name}`);
}

export function attachTonoElement(
  el: Element,
  initialValue: TonoElementBinding,
  defaultInstance?: TonoInstance,
  initialForcedEvent?: TonoEvent,
): AttachedTonoElement {
  if (!el || typeof el.addEventListener !== "function") {
    return {
      update() {},
      destroy() {},
    };
  }

  const cleanups: Array<() => void> = [];

  function detach(): void {
    for (const fn of cleanups) fn();
    cleanups.length = 0;
  }

  function apply(value: TonoElementBinding, forcedEvent?: TonoEvent): void {
    detach();
    const { events, playOpts, instance } = resolveBinding(value, forcedEvent);
    const activeInstance = instance ?? defaultInstance;
    const trigger = (preset: string): void => {
      const attrMods =
        typeof el.getAttribute === "function"
          ? parseTonoModifiers(
              readElementAttr(el, "tono-volume"),
              readElementAttr(el, "tono-pitch"),
            )
          : undefined;
      const mergedOpts =
        attrMods &&
        (attrMods.volume !== undefined || attrMods.pitch !== undefined)
          ? { ...attrMods, ...playOpts }
          : playOpts;
      if (activeInstance) activeInstance.play(preset, mergedOpts);
      else defaultPlay(preset, mergedOpts);
    };

    const listen = (type: string, fn: EventListener): void => {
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
        if (!isTouchHover(ev)) trigger(preset);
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
    },
  };
}
