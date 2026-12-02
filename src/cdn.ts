import { TONO_PRESETS, createTono, parseTonoAttr } from "./index.js";
import type { TonoPack } from "./index.js";

if (typeof window !== "undefined") {
  const script = document.currentScript;
  const rawPack = script?.getAttribute("data-tono-pack");
  const instance = createTono(rawPack ? { pack: rawPack as TonoPack } : {});
  const api = {
    ...instance,
    createTono,
    parseTonoAttr,
    TONO_PRESETS,
  };

  (window as unknown as { Tono?: typeof api }).Tono = api;
  if (!script?.hasAttribute("data-tono-manual")) {
    if (document.readyState === "loading") {
      document.addEventListener(
        "DOMContentLoaded",
        () => instance.bindDom(document),
        { once: true },
      );
    } else {
      instance.bindDom(document);
    }
  }
}
