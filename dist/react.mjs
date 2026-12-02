"use client";
import { useMemo, useSyncExternalStore } from "react";
import {
  TONO_PRESETS,
  isMuted as defaultIsMuted,
  play as defaultPlay,
  setMuted as defaultSetMuted,
  subscribe as defaultSubscribe
} from "./index.mjs";
const getServerMuted = () => false;
const subscribeDefault = (onStoreChange) => defaultSubscribe(() => {
  onStoreChange();
});
const DEFAULT_TONO_RESULT = Object.freeze({
  presets: TONO_PRESETS,
  play: defaultPlay,
  setMuted: defaultSetMuted,
  isMuted: defaultIsMuted,
  toggleMuted: () => defaultSetMuted(!defaultIsMuted())
});
export function useTono(instance) {
  return useMemo(() => {
    if (!instance)
      return DEFAULT_TONO_RESULT;
    return {
      presets: instance.presets,
      play: (preset, opts) => instance.play(preset, opts),
      setMuted: (muted) => instance.setMuted(muted),
      isMuted: () => instance.isMuted(),
      toggleMuted: () => instance.setMuted(!instance.isMuted())
    };
  }, [instance]);
}
export function useTonoMuted(instance) {
  const subscribe = useMemo(() => instance ? (onStoreChange) => instance.subscribe(() => {
    onStoreChange();
  }) : subscribeDefault, [instance]);
  const getSnapshot = useMemo(() => instance ? () => instance.isMuted() : defaultIsMuted, [instance]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerMuted);
}
