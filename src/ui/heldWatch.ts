/**
 * Keeps the page's one record of what is held, from the window's own events. It sees pads as keys that
 * come up at once, so a pad never counts as held; the quiet window still guards it.
 */

import { HeldInputs } from '../input/heldInput';
import { isGameKey } from '../input/keyboard';

let held: HeldInputs | null = null;

/** Starts listening, once. */
function startWatch(inputs: HeldInputs): void {
  const capture = { capture: true, passive: true };
  const up = (event: PointerEvent): void => inputs.pointerUp(event.pointerId);
  window.addEventListener('pointerdown', (event) => inputs.pointerDown(event.pointerId), capture);
  window.addEventListener('pointerup', up, capture);
  window.addEventListener('pointercancel', up, capture);
  window.addEventListener(
    'keydown',
    (event) => {
      if (isGameKey(event.code)) inputs.keyDown(event.code);
    },
    capture,
  );
  window.addEventListener('keyup', (event) => inputs.keyUp(event.code), capture);
  window.addEventListener('blur', () => inputs.clear());
  document.addEventListener('visibilitychange', () => inputs.clear());
}

/** The page's record of what is held, started on first use. */
export function heldInputs(): HeldInputs {
  if (held === null) {
    held = new HeldInputs();
    startWatch(held);
  }
  return held;
}
