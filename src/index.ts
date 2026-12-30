// Tono — Tactile Web Audio micro-sound UI kit (0 KB external audio assets)

import {
  ENGINE_PRESETS,
  createTonoEngine,
  parseAttr,
  parseModifiers,
  scheduleSynth,
} from "./engine.js";
import type { PackProfile } from "./engine.js";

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

export interface TonoFilterOptions {
  /** Biquad filter type (default "lowpass") */
  type?: BiquadFilterType;
  /** Filter cutoff or center frequency in Hz (clamped to [20, 20000]) */
  frequency?: number;
  /** Filter resonance / Q factor (clamped to [0.0001, 1000]) */
  Q?: number;
  /** Filter gain in dB for peaking/shelf filters */
  gain?: number;
}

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
  /** Attack ramp duration (seconds) */
  attack?: number;
  /** Decay ramp duration (seconds) */
  decay?: number;
  /** Optional BiquadFilterNode shaping */
  filter?: TonoFilterOptions;
}

export interface TonoPlayOptions {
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

export const TONO_PRESETS: readonly TonoPreset[] = ENGINE_PRESETS;

export function parseTonoAttr(
  raw: string | null | undefined,
): Partial<Record<TonoEvent, TonoPreset>> {
  return parseAttr(raw) as Partial<Record<TonoEvent, TonoPreset>>;
}

export function parseTonoModifiers(
  rawVolume?: string | null,
  rawPitch?: string | null,
): TonoAttrModifiers {
  return parseModifiers(rawVolume, rawPitch);
}

function isFin(n: number | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function scheduleDspTone(
  ctx: AudioContext,
  spec: TonoToneSpec,
  volume: number,
  opts: TonoPlayOptions,
  pack: PackProfile,
): void {
  const dm = pack[1];
  const rawA = opts.attack ?? spec.attack;
  const rawD = opts.decay ?? spec.decay;
  const decay = isFin(rawD) && rawD >= 0 ? Math.max(0.005, rawD) : undefined;
  const baseD = Math.max(0.012, spec.d * dm);
  const attack =
    isFin(rawA) && rawA >= 0
      ? Math.max(0.001, rawA)
      : Math.min(0.012, (decay ?? baseD) * 0.25);
  const d =
    decay !== undefined
      ? Math.max(0.012, attack + decay)
      : Math.max(baseD, attack + 0.005);

  const p0 = isFin(opts.pitch) && opts.pitch > 0 ? opts.pitch : 1;
  const p1 = isFin(opts.pitchEnd) && opts.pitchEnd > 0 ? opts.pitchEnd : p0;
  const flt =
    spec.filter && opts.filter
      ? { ...spec.filter, ...opts.filter }
      : (opts.filter ?? spec.filter);
  let biquad: BiquadFilterNode | undefined;
  if (flt && typeof ctx.createBiquadFilter === "function") {
    const now = ctx.currentTime + (spec.w || 0) * dm;
    biquad = ctx.createBiquadFilter();
    if (flt.type) biquad.type = flt.type;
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

export function createTono(config: TonoConfig = {}): TonoInstance {
  return createTonoEngine(config, scheduleDspTone);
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
