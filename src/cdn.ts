import {
  ENGINE_PRESETS,
  createTonoEngine,
  parseAttr,
  scheduleSynth,
} from "./engine.js";
import type { PackProfile } from "./engine.js";
import type {
  TonoConfig,
  TonoPack,
  TonoPlayOptions,
  TonoToneSpec,
  parseTonoAttr,
} from "./index.js";

function scheduleCoreTone(
  ctx: AudioContext,
  spec: TonoToneSpec,
  volume: number,
  opts: TonoPlayOptions,
  pack: PackProfile,
): void {
  const d = Math.max(0.012, spec.d * pack[1]);
  const p = opts.pitch ?? 1;
  scheduleSynth(ctx, spec, volume, p, p, Math.min(0.012, d * 0.25), d, pack);
}

if (typeof window !== "undefined") {
  const doc = document;
  const script = doc.currentScript;
  const rawPack = script?.getAttribute("data-tono-pack");
  const mk = (config?: TonoConfig) =>
    createTonoEngine(config, scheduleCoreTone);
  const instance = mk(rawPack ? { pack: rawPack as TonoPack } : {});
  const api = {
    ...instance,
    createTono: mk,
    parseTonoAttr: parseAttr as typeof parseTonoAttr,
    TONO_PRESETS: ENGINE_PRESETS,
  };

  (window as unknown as { Tono?: typeof api }).Tono = api;
  if (!script?.hasAttribute("data-tono-manual")) {
    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", () => instance.bindDom(doc), {
        once: true,
      });
    } else {
      instance.bindDom(doc);
    }
  }
}
