/**
 * The short wait before a match that was not ready in time: one comic line and a bouncing dot, which the
 * compositor animates, so it keeps moving even if the main thread is busy.
 */

import { LOADING_LINES } from '../copy';
import type { Screen } from '../router';
import { element, screenRoot } from './dom';

let nextLine = 0;

/** The next line, in turn. */
function pickLine(): string {
  const line = LOADING_LINES[nextLine % LOADING_LINES.length] ?? '';
  nextLine += 1;
  return line;
}

/** Builds the loading screen. */
export function loadingScreen(): Screen {
  const node = screenRoot('loading');
  node.setAttribute('role', 'status');
  node.append(element('p', 'loading-line', pickLine()), element('span', 'loading-dot'));
  return { name: 'loading', node };
}
