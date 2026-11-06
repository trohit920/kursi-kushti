/**
 * Deterministic mulberry32 pseudo-random generator over an explicit integer state.
 * Pure functions only: the caller threads the returned state into the next call.
 */

const GOLDEN_GAMMA = 0x6d2b79f5;
const SHIFT_A = 15;
const SHIFT_B = 7;
const SHIFT_C = 14;
const XOR_MASK_B = 61;

/** Result of one generator step: an integer in 0..2^32-1 and the next state. */
export interface RandomResult {
  value: number;
  state: number;
}

/** Advances a mulberry32 state and returns the unsigned 32-bit output. */
export function nextRandom(state: number): RandomResult {
  const nextState = (state + GOLDEN_GAMMA) >>> 0;
  let mixed = Math.imul(nextState ^ (nextState >>> SHIFT_A), nextState | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> SHIFT_B), mixed | XOR_MASK_B);
  const value = (mixed ^ (mixed >>> SHIFT_C)) >>> 0;
  return { value, state: nextState };
}

/** Draws an integer in 0..exclusiveMax-1 using the remainder of one generator step. */
export function randomInt(state: number, exclusiveMax: number): RandomResult {
  const draw = nextRandom(state);
  return { value: draw.value % exclusiveMax, state: draw.state };
}

/** Result of drawing several items: the items, in drawn order, and the next generator state. */
export interface DrawResult<T> {
  picked: T[];
  state: number;
}

/** Draws count different items from a pool by a partial Fisher-Yates shuffle, leaving the pool alone. */
export function drawDistinct<T>(pool: readonly T[], count: number, state: number): DrawResult<T> {
  const items = [...pool];
  const picked: T[] = [];
  let next = state;
  for (let i = 0; i < count && items.length > 0; i++) {
    const draw = randomInt(next, items.length);
    next = draw.state;
    picked.push(...items.splice(draw.value, 1));
  }
  return { picked, state: next };
}
