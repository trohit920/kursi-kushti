/**
 * A plain screen for when a match could not start or stopped part-way: it says what failed, in words,
 * and offers the way back to the menu and a reload, so the player is never left on a blank or frozen
 * page. Files that failed to load only come back with a reload.
 */

import { RECOVERY_BACK_LABEL, RECOVERY_HEADING, RELOAD_LABEL } from '../copy';
import type { Screen } from '../router';
import { element, screenRoot } from './dom';
import { MenuList } from './menuList';

/** Builds the recovery screen; cause is the plain sentence naming what failed. */
export function recoveryScreen(cause: string, onBack: () => void): Screen {
  const node = screenRoot('recovery');
  const list = new MenuList(
    [
      { label: RECOVERY_BACK_LABEL, onSelect: onBack },
      { label: RELOAD_LABEL, onSelect: () => location.reload() },
    ],
    'menu-list',
  );
  const message = element('p', 'recovery-cause', cause);
  message.setAttribute('role', 'alert');
  const panel = element('div', 'pause-panel');
  panel.append(element('h2', 'screen-heading', RECOVERY_HEADING), message, list.node);
  node.append(panel);
  return {
    name: 'recovery',
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') onBack();
      else list.onKey(event);
    },
  };
}
