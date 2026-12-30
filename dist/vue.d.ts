import type { TonoElementBinding, TonoElementOptions, TonoPresetName } from "./element.js";
import type { TonoEvent, TonoFilterOptions, TonoInstance, TonoPlayOptions, TonoPreset, TonoToneSpec } from "./index.js";
export type { TonoElementBinding, TonoElementOptions, TonoEvent, TonoFilterOptions, TonoInstance, TonoPlayOptions, TonoPreset, TonoPresetName, TonoToneSpec, };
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
export declare function createTonoDirective(instance?: TonoInstance): TonoVueDirective;
export declare const vTono: TonoVueDirective;
export declare function createTonoPlugin(instance?: TonoInstance): TonoVuePlugin;
export declare const tonoPlugin: TonoVuePlugin;
