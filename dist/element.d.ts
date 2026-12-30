import type { TonoEvent, TonoFilterOptions, TonoInstance, TonoPreset } from "./index.js";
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
export type TonoElementBinding = TonoPresetName | TonoElementOptions | false | null | undefined;
export interface AttachedTonoElement {
    update(value: TonoElementBinding, forcedEvent?: TonoEvent): void;
    destroy(): void;
}
export declare function attachTonoElement(el: Element, initialValue: TonoElementBinding, defaultInstance?: TonoInstance, initialForcedEvent?: TonoEvent): AttachedTonoElement;
