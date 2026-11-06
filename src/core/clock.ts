/**
 * Fixed-step clock that converts variable frame time into whole simulation ticks.
 * Leftover time carries between frames; a long stall is capped and its backlog dropped.
 */

import { MAX_STEPS_PER_FRAME, MS_PER_SECOND, TICKS_PER_SECOND } from './constants';

/** Accumulated real time, in microsecond-free integer form, not yet turned into steps. */
export interface ClockState {
  /** Leftover time scaled by TICKS_PER_SECOND (millisecond-ticks), always below MS_PER_SECOND. */
  carry: number;
}

/** Result of advancing the clock: its new state and how many ticks to simulate. */
export interface ClockAdvance {
  clock: ClockState;
  steps: number;
}

/** Creates a clock with no accumulated time. */
export function createClock(): ClockState {
  return { carry: 0 };
}

/** Adds elapsed milliseconds and returns whole steps due, capped at MAX_STEPS_PER_FRAME. */
export function advanceClock(clock: ClockState, elapsedMs: number): ClockAdvance {
  if (!(elapsedMs > 0)) {
    return { clock: { carry: clock.carry }, steps: 0 };
  }
  const total = clock.carry + Math.trunc(elapsedMs * TICKS_PER_SECOND);
  const due = Math.trunc(total / MS_PER_SECOND);
  if (due > MAX_STEPS_PER_FRAME) {
    return { clock: { carry: 0 }, steps: MAX_STEPS_PER_FRAME };
  }
  return { clock: { carry: total - due * MS_PER_SECOND }, steps: due };
}
