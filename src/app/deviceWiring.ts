/**
 * Connects the page-wide input devices to the app: the touch-mode watcher, the rotate prompt that
 * pauses a match when a phone is held upright, and the gamepad reader that drives menus and Start.
 * It holds no rules of its own; each part lives in src/input or src/ui and is only joined here.
 */

import { browserPads } from '../input/padInput';
import { PadMenuInput } from '../input/padMenuInput';
import { RotatePrompt } from '../ui/rotatePrompt';
import { touchMode } from '../ui/touchMode';
import type { Game } from './game';
import type { PauseFlow } from './pauseFlow';

/** What the device wiring needs from the app. */
export interface DeviceWiringDeps {
  game: Game;
  pause: PauseFlow;
}

/** Starts touch detection, the rotate prompt and the gamepad menu reader. */
export function wireDevices(deps: DeviceWiringDeps): void {
  const touch = touchMode();
  new RotatePrompt(document.body, touch, () => deps.pause.request('hide'));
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
