/**
 * Timing guard for buttons that appear right after a match or a pick. Attack and jump keys also
 * activate buttons, so a player still mashing could press a fresh one. Its buttons stay inert until
 * the game keys have been quiet for a moment, however long the mash goes on. A list may open early to a
 * deliberate finger or mouse: such a press began on the button itself, after it arrived.
 */

/** Milliseconds of quiet, after a screen shows or a game key is last pressed, before buttons work. */
export const REMATCH_ARM_DELAY_MS = 600;

/** One press of a guarded button. */
export interface GuardedPress {
  /** When the quiet window began; null means the screen is not showing. */
  quietSinceMs: number | null;
  nowMs: number;
  /** True for a finger or mouse, false for a key or a pad. */
  byPointer: boolean;
  /** True for a list that takes a pointer press before the quiet window has run. */
  opensEarly: boolean;
  /** True when a game key or pointer was already down as the list arrived. */
  heldOnArrival: boolean;
}

/** True once the quiet window has run its length; null means the screen is not showing. */
export function rematchArmed(quietSinceMs: number | null, nowMs: number): boolean {
  if (quietSinceMs === null) return false;
  return nowMs - quietSinceMs >= REMATCH_ARM_DELAY_MS;
}

/** When the quiet window began, after a game key at nowMs; armed buttons stay armed. */
export function quietSinceAfterKey(quietSinceMs: number | null, nowMs: number): number | null {
  if (quietSinceMs === null || rematchArmed(quietSinceMs, nowMs)) return quietSinceMs;
  return nowMs;
}

/** Whether a press of a guarded button counts. */
export function rematchPressCounts(press: GuardedPress): boolean {
  if (press.quietSinceMs === null) return false;
  if (rematchArmed(press.quietSinceMs, press.nowMs)) return true;
  return press.byPointer && press.opensEarly && !press.heldOnArrival;
}
