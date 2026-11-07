/**
 * When a match start last moved on. Each step of getting a match ready says so here, so the start's
 * deadline can tell a slow phone that is getting there from a step that is stuck.
 */

let lastMs = 0;

/** A step of a match start has just finished. */
export function noteStartProgress(): void {
  lastMs = performance.now();
}

/** When the last step finished, on the performance clock, in ms. */
export function lastStartProgressMs(): number {
  return lastMs;
}
