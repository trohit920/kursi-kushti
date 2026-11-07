/**
 * The title screen: the game's name as a poster, and any key, click or tap carries on. The disclaimer
 * is the page footer, which this screen shows large.
 */

import { PROMPT_KEYS, PROMPT_TAP } from '../copy';
import type { Screen } from '../router';
import { element, screenRoot } from './dom';

/** Function keys belong to the browser (reload, developer tools), not to the game. */
const FUNCTION_KEY = /^F\d+$/;

/** Builds the logo type; other screens reuse it smaller. */
export function buildLogo(): HTMLElement {
  const logo = element('div', 'logo');
  logo.append(element('span', 'logo-top', 'Neta'), element('span', 'logo-bottom', 'Brawls'));
  return logo;
}

/** Builds the title screen. */
export function titleScreen(onContinue: () => void): Screen {
  const node = screenRoot('title');
  const prompt = element('p', 'press-any-key');
  prompt.append(
    element('span', 'prompt-keys', PROMPT_KEYS),
    element('span', 'prompt-tap', PROMPT_TAP),
  );
  node.append(buildLogo(), prompt);
  const onClick = (): void => onContinue();
  return {
    name: 'title',
    node,
    onShown: () => document.addEventListener('click', onClick),
    onKey: (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (FUNCTION_KEY.test(event.code)) return;
      event.preventDefault();
      onContinue();
    },
    dispose: () => document.removeEventListener('click', onClick),
  };
}
