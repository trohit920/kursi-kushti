/**
 * Pure rain timing: where a drop is at a moment, from its share of the fall and the clock. No state
 * is kept per drop, so stopping the clock freezes the rain exactly, which reduced motion relies on.
 */

/** Height a drop lands at, in scene units. */
export const RAIN_FLOOR = 0;
/** Height a drop starts from, in scene units. */
export const RAIN_CEILING = 9;
/** How far a drop falls each tick, in scene units. */
const FALL_PER_TICK = 0.28;

/** The height of a drop with a starting share in 0..1 after some ticks, wrapped into the fall. */
export function rainDropHeight(offset: number, clockTicks: number): number {
  const span = RAIN_CEILING - RAIN_FLOOR;
  const fallen = (offset * span + clockTicks * FALL_PER_TICK) % span;
  return RAIN_CEILING - fallen;
}
