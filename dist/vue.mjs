import { attachTonoElement } from "./element.mjs";
function resolveVueEvent(binding) {
  if (binding.arg === "hover" || binding.arg === "click" || binding.arg === "focus") {
    return binding.arg;
  }
  const mods = binding.modifiers;
  if (!mods)
    return;
  if (mods.hover)
    return "hover";
  if (mods.focus)
    return "focus";
  if (mods.click)
    return "click";
  return;
}
export function createTonoDirective(instance) {
  const attached = new WeakMap;
  return {
    mounted(el, binding) {
      attached.set(el, attachTonoElement(el, binding.value, instance, resolveVueEvent(binding)));
    },
    updated(el, binding) {
      const current = attached.get(el);
      const forcedEvent = resolveVueEvent(binding);
      if (current) {
        current.update(binding.value, forcedEvent);
      } else {
        attached.set(el, attachTonoElement(el, binding.value, instance, forcedEvent));
      }
    },
    unmounted(el) {
      attached.get(el)?.destroy();
      attached.delete(el);
    },
    getSSRProps() {
      return {};
    }
  };
}
export const vTono = createTonoDirective();
export function createTonoPlugin(instance) {
  const directive = instance ? createTonoDirective(instance) : vTono;
  return {
    install(app) {
      app.directive("tono", directive);
    }
  };
}
export const tonoPlugin = createTonoPlugin();
