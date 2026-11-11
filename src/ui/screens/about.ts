/**
 * The About screen: one line on what this game is, and the credit for the 3D models. The disclaimer is the page footer, which this
 * screen shows large.
 */

import { ABOUT_LINE, MODEL_CREDIT_LINE } from '../copy';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';
import { buildLogo } from './title';

/** Builds the About screen. */
export function aboutScreen(onBack: () => void): Screen {
  const node = screenRoot('about');
  const back = backButton(onBack);
  node.append(
    back,
    buildLogo(),
    element('p', 'about-line', ABOUT_LINE),
    element('p', 'about-credit', MODEL_CREDIT_LINE),
  );
  return {
    name: 'about',
    node,
    onShown: () => back.focus(),
    onKey: (event) => {
      if (event.code === 'Escape' || event.code === 'KeyJ') onBack();
    },
  };
}
