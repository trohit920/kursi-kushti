/**
 * Timing guard for the Rematch button. Space is also the jump key, so a player mashing it at the
 * end of a match could press the freshly shown button; the button stays inert for a short delay.
 */

/** Milliseconds after the end panel shows during which Rematch ignores activation and focus. */
export const REMATCH_ARM_DELAY_MS = 600;

/** True once the panel has been visible for the arm delay; null means it is not showing. */
export function rematchArmed(shownAtMs: number | null, nowMs: number): boolean {
  if (shownAtMs === null) return false;
  return nowMs - shownAtMs >= REMATCH_ARM_DELAY_MS;
}
