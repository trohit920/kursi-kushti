/**
 * Timing guard for buttons that appear right after a match or a pick. Attack and jump keys also
 * activate buttons, so a player still mashing could press a fresh one. Its buttons stay inert until
 * the game keys have been quiet for a moment, however long the mash goes on.
 */

/** Milliseconds of quiet, after a screen shows or a game key is last pressed, before buttons work. */
export const REMATCH_ARM_DELAY_MS = 600;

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
