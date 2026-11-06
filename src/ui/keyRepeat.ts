/**
 * Decides which key presses reach a menu screen. A held key makes the browser send repeats; only the
 * keys that move focus should keep going, so holding Escape or Enter cannot flip a menu back and
 * forth.
 */

/** Keys that move focus or a cursor, which are allowed to repeat while held. */
const FOCUS_MOVE_KEYS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
]);

/** True when a key press should reach the screen: every first press, and repeats of focus keys. */
export function shouldDeliverKey(code: string, isRepeat: boolean): boolean {
  return !isRepeat || FOCUS_MOVE_KEYS.has(code);
}
