import { attachTonoElement } from "./element.js";
import type {
  TonoElementBinding,
  TonoElementOptions,
  TonoPresetName,
} from "./element.js";
import {
  isMuted as defaultIsMuted,
  setMuted as defaultSetMuted,
  subscribe as defaultSubscribe,
} from "./index.js";
import type {
  TonoEvent,
  TonoFilterOptions,
  TonoInstance,
  TonoPlayOptions,
  TonoPreset,
  TonoToneSpec,
} from "./index.js";

export type {
  TonoElementBinding,
  TonoElementOptions,
  TonoEvent,
  TonoFilterOptions,
  TonoInstance,
  TonoPlayOptions,
  TonoPreset,
  TonoPresetName,
  TonoToneSpec,
};

export interface TonoSvelteActionReturn<P = TonoElementBinding> {
  update(parameter?: P): void;
  destroy(): void;
}

export type TonoSvelteAction<P = TonoElementBinding> = (
  node: Element,
  parameter?: P,
) => TonoSvelteActionReturn<P>;

export interface TonoMutedStore {
  subscribe(run: (muted: boolean) => void): () => void;
  setMuted(muted: boolean): boolean;
  toggleMuted(): boolean;
  isMuted(): boolean;
}

export function createTonoAction(instance?: TonoInstance): TonoSvelteAction {
  return (node, parameter) => {
    const attached = attachTonoElement(node, parameter, instance);
    return {
      update(nextParameter) {
        attached.update(nextParameter);
      },
      destroy() {
        attached.destroy();
      },
    };
  };
}

export const tono: TonoSvelteAction = createTonoAction();

export function createTonoMutedStore(instance?: TonoInstance): TonoMutedStore {
  const getMuted = instance ? () => instance.isMuted() : defaultIsMuted;
  const updateMuted = instance
    ? (muted: boolean) => instance.setMuted(muted)
    : defaultSetMuted;
  const sub = instance
    ? (fn: (muted: boolean) => void) => instance.subscribe(fn)
    : defaultSubscribe;

  return {
    subscribe(run) {
      run(getMuted());
      return sub(run);
    },
    setMuted: updateMuted,
    toggleMuted: () => updateMuted(!getMuted()),
    isMuted: getMuted,
  };
}

export const tonoMuted: TonoMutedStore = createTonoMutedStore();
