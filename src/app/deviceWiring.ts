/**
 * Connects the page-wide input devices to the app: the touch-mode watcher, the once-only landscape hint
 * for a phone held upright, and the gamepad reader that drives menus and Start. It holds no rules of its
 * own; each part lives in src/input or src/ui and is only joined here.
 */

import { browserPads } from '../input/padInput';
import { PadMenuInput } from '../input/padMenuInput';
import { liveViewport, onViewportChange } from '../render/viewportWatch';
import { heldInputs } from '../ui/heldWatch';
import { LandscapeHint } from '../ui/landscapeHint';
import { touchMode } from '../ui/touchMode';
import type { Game } from './game';
import { browserStore } from './storage';

/** What the device wiring needs from the app. */
export interface DeviceWiringDeps {
  game: Game;
}

/** Starts touch detection, the landscape hint and the gamepad menu reader. */
export function wireDevices(deps: DeviceWiringDeps): void {
  const touch = touchMode();
  heldInputs();
  const hint = new LandscapeHint({
    size: liveViewport,
    isCoarsePrimary: () => touch.isCoarsePrimary(),
    matchRunning: () => deps.game.isRunning(),
    store: browserStore(),
  });
  const refreshHint = (): void => hint.update();
  onViewportChange(refreshHint);
  touch.onChange(refreshHint);
  refreshHint();
  new PadMenuInput({
    source: browserPads,
    menuShown: () => document.body.dataset.screen !== undefined,
    matchRunning: () => deps.game.isRunning(),
    requestFrame: (callback) => requestAnimationFrame(callback),
    cancelFrame: (handle) => cancelAnimationFrame(handle),
    sendKey: (code, repeat) => sendKey(code, repeat),
  }).start();
}

/** Delivers a key press and release to the window, as the keyboard would. */
function sendKey(code: string, repeat: boolean): void {
  const init = { code, key: code, repeat, bubbles: true, cancelable: true };
  window.dispatchEvent(new KeyboardEvent('keydown', init));
  window.dispatchEvent(new KeyboardEvent('keyup', { ...init, repeat: false }));
}
