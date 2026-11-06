/**
 * The main menu: the game's five doors in big type, and the player's Approval in the corner.
 */

import type { Screen } from '../router';
import { element, screenRoot } from './dom';
import { MenuList } from './menuList';
import { buildLogo } from './title';

/** Where the main menu can lead. */
export interface MainMenuActions {
  versusAi(): void;
  twoPlayers(): void;
  leaderboard(): void;
  options(): void;
  about(): void;
  back(): void;
}

/** Builds the corner stamp showing the player's points. */
export function approvalStamp(approval: number): HTMLElement {
  const stamp = element('div', 'approval-stamp');
  stamp.append(
    element('span', 'approval-value', String(approval)),
    element('span', 'approval-label', 'Approval'),
  );
  return stamp;
}

/** Builds the main menu. */
export function mainMenuScreen(actions: MainMenuActions, approval: number): Screen {
  const node = screenRoot('menu');
  const list = new MenuList(
    [
      { label: 'Versus AI', onSelect: actions.versusAi },
      { label: '2 Players', onSelect: actions.twoPlayers },
      { label: 'Leaderboard', onSelect: actions.leaderboard },
      { label: 'Options', onSelect: actions.options },
      { label: 'About', onSelect: actions.about },
    ],
    'menu-list',
  );
  const side = element('div', 'menu-side');
  side.append(buildLogo(), approvalStamp(approval));
  node.append(list.node, side);
  return {
    name: 'menu',
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') actions.back();
      else list.onKey(event);
    },
  };
}
