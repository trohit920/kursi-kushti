/** Test helpers: deep freezing and repeated stepping of a match. */

import { stepMatch } from '../../src/core/match';
import type { InputFrame, MatchState } from '../../src/core/types';

/** Recursively freezes a value so any mutation attempt throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Steps a match n times with the same inputs each tick. */
export function run(state: MatchState, inputs: [InputFrame, InputFrame], n: number): MatchState {
  let current = state;
  for (let i = 0; i < n; i++) current = stepMatch(current, inputs);
  return current;
}
