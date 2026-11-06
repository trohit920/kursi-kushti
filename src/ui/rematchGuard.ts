/**
 * Timing guard for buttons that appear right after a match or a pick. Attack and jump keys also
 * activate buttons, so a player still mashing could press a fresh one; it stays inert for a moment.
 */

/** Milliseconds after a screen shows during which its buttons ignore activation and focus. */
export const REMATCH_ARM_DELAY_MS = 600;

/** True once the screen has been visible for the arm delay; null means it is not showing. */
export function rematchArmed(shownAtMs: number | null, nowMs: number): boolean {
  if (shownAtMs === null) return false;
  return nowMs - shownAtMs >= REMATCH_ARM_DELAY_MS;
}
