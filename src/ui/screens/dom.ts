/**
 * Small DOM helpers shared by the menu screens, plus the pieces more than one screen shows: the
 * back button, key chips and the storage note.
 */

import { STORAGE_BLOCKED_NOTE } from '../copy';

/** Creates an element with a class name and optional text. */
export function element(tag: string, className: string, text = ''): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Creates a button that runs onClick. */
export function actionButton(
  className: string,
  text: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

/** Creates a little picture of a keyboard key. */
export function keyChip(label: string): HTMLElement {
  return element('kbd', 'key-chip', label);
}

/** Creates the Back button every sub-screen has, with its Esc chip. */
export function backButton(onBack: () => void): HTMLButtonElement {
  const button = actionButton('back-button', 'Back', onBack);
  button.prepend(keyChip('Esc'));
  return button;
}

/** Creates the note that progress is not being saved, or null when storage works. */
export function storageNote(storageAvailable: boolean): HTMLElement | null {
  if (storageAvailable) return null;
  const note = element('p', 'storage-note', STORAGE_BLOCKED_NOTE);
  note.setAttribute('role', 'status');
  return note;
}

/** Creates the root of a screen. */
export function screenRoot(name: string): HTMLElement {
  return element('section', `screen screen-${name}`);
}
