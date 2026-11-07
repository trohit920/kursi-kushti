/**
 * Timing guard for buttons that appear right after a match or a pick. A player still mashing, by key or
 * on the on-screen controls, could press a fresh one, so its buttons stay inert until the page has been
 * quiet for a moment, however long the mash goes on. A list may open early to a deliberate finger or
 * mouse, but only if nothing suggests a mash: nothing held, and nothing pressed just before it arrived,
 * apart from the press that brought it up.
 */

/** Milliseconds of quiet, after a screen shows or a press is last made, before buttons work. */
export const REMATCH_ARM_DELAY_MS = 600;
/** A press this soon before a list arrives means the player was mashing, in ms. */
export const QUIET_BEFORE_ARRIVAL_MS = 600;
/** A press beginning sooner than this after arrival is a mash carrying on, not a choice, in ms. */
export const EARLY_PRESS_MIN_MS = 200;

/** One press of a guarded button. */
export interface GuardedPress {
  /** When the quiet window began; null means the screen is not showing. */
  quietSinceMs: number | null;
  nowMs: number;
  /** True for a finger or mouse, false for a key or a pad. */
  byPointer: boolean;
  /** True when the list arrived open to a pointer. */
  openEarly: boolean;
  arrivedMs: number;
  /** When the pointer went down. */
  pressBeganMs: number;
}

/** What a list knows as it arrives. */
export interface Arrival {
  nowMs: number;
  /** When a press was last made anywhere on the page; null for never. */
  lastPressMs: number | null;
  /** True when a click brought the list up, so the last press was the choice that led here. */
  arrivedByClick: boolean;
  /** True when a game key or pointer is down now. */
  held: boolean;
}

/** True once the quiet window has run its length; null means the screen is not showing. */
export function rematchArmed(quietSinceMs: number | null, nowMs: number): boolean {
  if (quietSinceMs === null) return false;
  return nowMs - quietSinceMs >= REMATCH_ARM_DELAY_MS;
}

/** When the quiet window began, after a press at nowMs; armed buttons stay armed. */
export function quietSinceAfterKey(quietSinceMs: number | null, nowMs: number): number | null {
  if (quietSinceMs === null || rematchArmed(quietSinceMs, nowMs)) return quietSinceMs;
  return nowMs;
}

/** Whether a list that may open early does so, on what it knows as it arrives. */
export function arrivalOpensEarly(arrival: Arrival): boolean {
  if (arrival.held) return false;
  if (arrival.arrivedByClick || arrival.lastPressMs === null) return true;
  return arrival.nowMs - arrival.lastPressMs >= QUIET_BEFORE_ARRIVAL_MS;
}

/** Whether a press of a guarded button counts. */
export function rematchPressCounts(press: GuardedPress): boolean {
  if (press.quietSinceMs === null) return false;
  if (rematchArmed(press.quietSinceMs, press.nowMs)) return true;
  if (!press.byPointer || !press.openEarly) return false;
  return press.pressBeganMs - press.arrivedMs >= EARLY_PRESS_MIN_MS;
}
