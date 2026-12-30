export type TonoPreset = "hover-tick" | "stage-drop" | "switch" | "zoom-in" | "zoom-out" | "confirm" | "error" | "tap";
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
export declare const TONO_PRESETS: readonly TonoPreset[];
export declare function parseTonoAttr(raw: string | null | undefined): Partial<Record<TonoEvent, TonoPreset>>;
export declare function parseTonoModifiers(rawVolume?: string | null, rawPitch?: string | null): TonoAttrModifiers;
export declare function createTono(config?: TonoConfig): TonoInstance;
export declare const play: TonoInstance["play"];
export declare const registerPreset: TonoInstance["registerPreset"];
export declare const setMuted: TonoInstance["setMuted"];
export declare const isMuted: TonoInstance["isMuted"];
export declare const subscribe: TonoInstance["subscribe"];
export declare const bindDom: TonoInstance["bindDom"];
