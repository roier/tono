"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  TONO_PRESETS,
  isMuted as defaultIsMuted,
  play as defaultPlay,
  setMuted as defaultSetMuted,
  subscribe as defaultSubscribe,
} from "./index.js";
import type {
  TonoFilterOptions,
  TonoInstance,
  TonoPlayOptions,
  TonoPreset,
  TonoToneSpec,
} from "./index.js";

export type {
  TonoFilterOptions,
  TonoInstance,
  TonoPlayOptions,
  TonoPreset,
  TonoToneSpec,
};

export interface UseTonoResult {
  readonly presets: readonly TonoPreset[];
  play(preset: TonoPreset | (string & {}), opts?: TonoPlayOptions): boolean;
  setMuted(muted: boolean): boolean;
  isMuted(): boolean;
  toggleMuted(): boolean;
}

const getServerMuted = (): boolean => false;

const subscribeDefault = (onStoreChange: () => void): (() => void) =>
  defaultSubscribe(() => {
    onStoreChange();
  });

const DEFAULT_TONO_RESULT: UseTonoResult = Object.freeze({
  presets: TONO_PRESETS,
  play: defaultPlay,
  setMuted: defaultSetMuted,
  isMuted: defaultIsMuted,
  toggleMuted: () => defaultSetMuted(!defaultIsMuted()),
});

export function useTono(instance?: TonoInstance): UseTonoResult {
  return useMemo<UseTonoResult>(() => {
    if (!instance) return DEFAULT_TONO_RESULT;
    return {
      presets: instance.presets,
      play: (preset, opts) => instance.play(preset, opts),
      setMuted: (muted) => instance.setMuted(muted),
      isMuted: () => instance.isMuted(),
      toggleMuted: () => instance.setMuted(!instance.isMuted()),
    };
  }, [instance]);
}

export function useTonoMuted(instance?: TonoInstance): boolean {
  const subscribe = useMemo(
    () =>
      instance
        ? (onStoreChange: () => void) =>
            instance.subscribe(() => {
              onStoreChange();
            })
        : subscribeDefault,
    [instance],
  );

  const getSnapshot = useMemo(
    () => (instance ? () => instance.isMuted() : defaultIsMuted),
    [instance],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerMuted);
}
