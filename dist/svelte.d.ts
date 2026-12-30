import type { TonoElementBinding, TonoElementOptions, TonoPresetName } from "./element.js";
import type { TonoEvent, TonoFilterOptions, TonoInstance, TonoPlayOptions, TonoPreset, TonoToneSpec } from "./index.js";
export type { TonoElementBinding, TonoElementOptions, TonoEvent, TonoFilterOptions, TonoInstance, TonoPlayOptions, TonoPreset, TonoPresetName, TonoToneSpec, };
export interface TonoSvelteActionReturn<P = TonoElementBinding> {
    update(parameter?: P): void;
    destroy(): void;
}
export type TonoSvelteAction<P = TonoElementBinding> = (node: Element, parameter?: P) => TonoSvelteActionReturn<P>;
export interface TonoMutedStore {
    subscribe(run: (muted: boolean) => void): () => void;
    setMuted(muted: boolean): boolean;
    toggleMuted(): boolean;
    isMuted(): boolean;
}
export declare function createTonoAction(instance?: TonoInstance): TonoSvelteAction;
export declare const tono: TonoSvelteAction;
export declare function createTonoMutedStore(instance?: TonoInstance): TonoMutedStore;
export declare const tonoMuted: TonoMutedStore;
