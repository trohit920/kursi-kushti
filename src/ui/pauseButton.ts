/**
 * The on-screen pause button for mouse and touch play, shown under the timer. It never takes focus,
 * so a jump or attack key pressed afterwards cannot click it by accident.
 */

import { keyChip } from './screens/dom';

const PAUSE_LABEL = 'Pause';
const PAUSE_KEY_LABEL = 'Esc';
const PAUSE_BUTTON_CLASS = 'pause-button';

/** Builds the pause button; onPause runs on a click or tap. */
export function buildPauseButton(onPause: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = PAUSE_BUTTON_CLASS;
  button.tabIndex = -1;
  button.setAttribute('aria-label', `${PAUSE_LABEL}, key ${PAUSE_KEY_LABEL}`);
  button.append(keyChip(PAUSE_KEY_LABEL), document.createTextNode(PAUSE_LABEL));
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', onPause);
  return button;
}
