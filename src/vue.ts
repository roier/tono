import { attachTonoElement } from "./element.js";
import type {
  AttachedTonoElement,
  TonoElementBinding,
  TonoElementOptions,
  TonoPresetName,
} from "./element.js";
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

export interface TonoVueDirectiveBinding<V = TonoElementBinding> {
  readonly value: V;
  readonly oldValue?: V | null;
  readonly arg?: string;
  readonly modifiers?: Readonly<Record<string, boolean | undefined>>;
}

export interface TonoVueDirective<V = TonoElementBinding> {
  mounted(el: Element, binding: TonoVueDirectiveBinding<V>): void;
  updated(el: Element, binding: TonoVueDirectiveBinding<V>): void;
  unmounted(el: Element): void;
  getSSRProps(): Record<string, never>;
}

export interface TonoVueAppLike {
  directive(name: string, directive: TonoVueDirective): unknown;
}

export interface TonoVuePlugin {
  install(app: TonoVueAppLike): void;
}

function resolveVueEvent(
  binding: TonoVueDirectiveBinding,
): TonoEvent | undefined {
  if (
    binding.arg === "hover" ||
    binding.arg === "click" ||
    binding.arg === "focus"
  ) {
    return binding.arg;
  }
  const mods = binding.modifiers;
  if (!mods) return undefined;
  if (mods.hover) return "hover";
  if (mods.focus) return "focus";
  if (mods.click) return "click";
  return undefined;
}

export function createTonoDirective(instance?: TonoInstance): TonoVueDirective {
  const attached = new WeakMap<Element, AttachedTonoElement>();

  return {
    mounted(el, binding) {
      attached.set(
        el,
        attachTonoElement(el, binding.value, instance, resolveVueEvent(binding)),
      );
    },
    updated(el, binding) {
      const current = attached.get(el);
      const forcedEvent = resolveVueEvent(binding);
      if (current) {
        current.update(binding.value, forcedEvent);
      } else {
        attached.set(
          el,
          attachTonoElement(el, binding.value, instance, forcedEvent),
        );
      }
    },
    unmounted(el) {
      attached.get(el)?.destroy();
      attached.delete(el);
    },
    getSSRProps() {
      return {};
    },
  };
}

export const vTono: TonoVueDirective = createTonoDirective();

export function createTonoPlugin(instance?: TonoInstance): TonoVuePlugin {
  const directive = instance ? createTonoDirective(instance) : vTono;
  return {
    install(app) {
      app.directive("tono", directive);
    },
  };
}

export const tonoPlugin: TonoVuePlugin = createTonoPlugin();
