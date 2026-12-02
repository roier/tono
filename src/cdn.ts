import {
  TONO_PRESETS,
  bindDom,
  createTono,
  isMuted,
  parseTonoAttr,
  play,
  setMuted,
  subscribe,
} from "./index.js";

const api = {
  play,
  createTono,
  setMuted,
  isMuted,
  subscribe,
  bindDom,
  parseTonoAttr,
  TONO_PRESETS,
};

if (typeof window !== "undefined") {
  (window as unknown as { Tono?: typeof api }).Tono = api;
  const script = document.currentScript;
  const manual = script?.hasAttribute("data-tono-manual");
  if (!manual) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => bindDom(document), {
        once: true,
      });
    } else {
      bindDom(document);
    }
  }
}
