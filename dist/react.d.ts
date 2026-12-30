import type { TonoFilterOptions, TonoInstance, TonoPlayOptions, TonoPreset, TonoToneSpec } from "./index.js";
export type { TonoFilterOptions, TonoInstance, TonoPlayOptions, TonoPreset, TonoToneSpec, };
export interface UseTonoResult {
    readonly presets: readonly TonoPreset[];
    play(preset: TonoPreset | (string & {}), opts?: TonoPlayOptions): boolean;
    setMuted(muted: boolean): boolean;
    isMuted(): boolean;
    toggleMuted(): boolean;
}
export declare function useTono(instance?: TonoInstance): UseTonoResult;
export declare function useTonoMuted(instance?: TonoInstance): boolean;
