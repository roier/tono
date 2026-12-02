import type { TonoInstance, TonoPlayOptions, TonoPreset } from "./index.js";
export type { TonoInstance, TonoPlayOptions, TonoPreset };
export interface UseTonoResult {
    readonly presets: readonly TonoPreset[];
    play(preset: TonoPreset | (string & {}), opts?: TonoPlayOptions): boolean;
    setMuted(muted: boolean): boolean;
    isMuted(): boolean;
    toggleMuted(): boolean;
}
export declare function useTono(instance?: TonoInstance): UseTonoResult;
export declare function useTonoMuted(instance?: TonoInstance): boolean;
