/**
 * Keeps the page's one record of what is held and when anything was last pressed, from the window's own
 * events, ahead of every handler. It sees a finger on any on-screen control and a game key alike, and pads
 * as keys that come up at once, so a pad never counts as held. It also knows when a click is being handled.
 */

import { HeldInputs } from '../input/heldInput';
import { isGameKey } from '../input/keyboard';

/** What the page knows about presses. */
export interface PressWatch {
  held: HeldInputs;
  /** When a pointer or game key last went down; null for never. */
  lastPressMs(): number | null;
  /** True while a click is being handled, so a screen shown now was brought up by it. */
  inClick(): boolean;
  /** Calls back on every press; the result stops it. */
  onPress(listener: () => void): () => void;
}

let watch: PressWatch | null = null;

/** Starts listening, once. */
function startWatch(): PressWatch {
  const held = new HeldInputs();
  const listeners = new Set<() => void>();
  let last: number | null = null;
  let clicking = false;
  const pressed = (): void => {
    last = performance.now();
    for (const listener of [...listeners]) listener();
  };
  const capture = { capture: true, passive: true };
  const up = (event: PointerEvent): void => held.pointerUp(event.pointerId);
  window.addEventListener(
    'pointerdown',
    (event) => {
      held.pointerDown(event.pointerId);
      pressed();
    },
    capture,
  );
  window.addEventListener('pointerup', up, capture);
  window.addEventListener('pointercancel', up, capture);
  window.addEventListener(
    'keydown',
    (event) => {
      if (!isGameKey(event.code)) return;
      held.keyDown(event.code);
      if (!event.repeat) pressed();
    },
    capture,
  );
  window.addEventListener('keyup', (event) => held.keyUp(event.code), capture);
  window.addEventListener(
    'click',
    () => {
      clicking = true;
      setTimeout(() => {
        clicking = false;
      }, 0);
    },
    capture,
  );
  window.addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => held.clear());
  return {
    held,
    lastPressMs: () => last,
    inClick: () => clicking,
    onPress: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The page's record of presses, started on first use. */
export function pressWatch(): PressWatch {
  watch ??= startWatch();
  return watch;
}
