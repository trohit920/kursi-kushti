/**
 * The newer method the game calls that iOS 15.0 to 15.3 and browsers from 2021 lack. It is added only
 * where missing, and importing this first in main.ts puts it in place before anything else runs. Without
 * Object.hasOwn a tap on a difficulty did nothing at all.
 */

/** The parts of the global scope that get filled in; a test hands in a bare one. */
export interface PolyfillScope {
  Object: { hasOwn(target: object, key: PropertyKey): boolean };
}

/** Whether an object has a key of its own, as Object.hasOwn says. */
function hasOwn(target: object, key: PropertyKey): boolean {
  // biome-ignore lint/suspicious/noPrototypeBuiltins: this stands in for the method the rule suggests.
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** Adds what a scope lacks and leaves the rest alone. */
export function installPolyfills(scope: PolyfillScope): void {
  scope.Object.hasOwn ??= hasOwn;
}

installPolyfills(globalThis as unknown as PolyfillScope);
