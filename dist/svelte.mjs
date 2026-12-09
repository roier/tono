import { attachTonoElement } from "./element.mjs";
import {
  isMuted as defaultIsMuted,
  setMuted as defaultSetMuted,
  subscribe as defaultSubscribe
} from "./index.mjs";
export function createTonoAction(instance) {
  return (node, parameter) => {
    const attached = attachTonoElement(node, parameter, instance);
    return {
      update(nextParameter) {
        attached.update(nextParameter);
      },
      destroy() {
        attached.destroy();
      }
    };
  };
}
export const tono = createTonoAction();
export function createTonoMutedStore(instance) {
  const getMuted = instance ? () => instance.isMuted() : defaultIsMuted;
  const updateMuted = instance ? (muted) => instance.setMuted(muted) : defaultSetMuted;
  const sub = instance ? (fn) => instance.subscribe(fn) : defaultSubscribe;
  return {
    subscribe(run) {
      run(getMuted());
      return sub(run);
    },
    setMuted: updateMuted,
    toggleMuted: () => updateMuted(!getMuted()),
    isMuted: getMuted
  };
}
export const tonoMuted = createTonoMutedStore();
