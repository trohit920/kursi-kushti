/**
 * The newer methods the game and Three.js call that iOS 15.0 to 15.3 and browsers from 2021 lack. Each
 * is added only where missing, and importing this first in main.ts puts them in place before anything
 * else runs. Without Object.hasOwn a tap on a difficulty did nothing at all.
 */

/** The parts of the global scope that get filled in; a test hands in a bare one. */
export interface PolyfillScope {
  Object: { hasOwn(target: object, key: PropertyKey): boolean };
  Array: { prototype: { at(this: readonly unknown[], index: number): unknown } };
}

/** Whether an object has a key of its own, as Object.hasOwn says. */
function hasOwn(target: object, key: PropertyKey): boolean {
  // biome-ignore lint/suspicious/noPrototypeBuiltins: this stands in for the method the rule suggests.
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** The item at an index, counting back from the end if negative, as Array.prototype.at says. */
function itemAt(this: readonly unknown[], index: number): unknown {
  const whole = Math.trunc(index) || 0;
  return this[whole < 0 ? this.length + whole : whole];
}

/** Adds whatever a scope lacks and leaves the rest alone. */
export function installPolyfills(scope: PolyfillScope): void {
  scope.Object.hasOwn ??= hasOwn;
  scope.Array.prototype.at ??= itemAt;
}

installPolyfills(globalThis as unknown as PolyfillScope);
