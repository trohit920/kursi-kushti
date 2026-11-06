/**
 * The results screen: who won, a line of commentary, points and unlocks, then rematch, change fighter
 * or main menu. Its buttons wait out the arm delay, so keys mashed at the end of a fight do nothing.
 */

import { HOTSEAT_NO_POINTS } from '../copy';
import { REMATCH_ARM_DELAY_MS } from '../rematchGuard';
import type { ResultsModel } from '../resultsModel';
import type { Screen } from '../router';
import { element, screenRoot, storageNote } from './dom';
import { MenuList } from './menuList';

/** Where the results screen can lead. */
export interface ResultsActions {
  rematch(): void;
  changeFighter(): void;
  mainMenu(): void;
}

/** Builds the block of points and unlocks. */
function buildPoints(model: ResultsModel): HTMLElement {
  const block = element('div', 'results-points');
  if (!model.showApproval) {
    block.append(element('p', 'results-friendly', HOTSEAT_NO_POINTS));
    return block;
  }
  block.append(
    element('p', 'results-gain', `+${model.approvalGained}`),
    element('p', 'results-total', `Approval ${model.approvalTotal}`),
  );
  for (const name of model.newUnlocks) {
    block.append(element('p', 'results-unlock', `${name} has joined your side`));
  }
  return block;
}

/** Builds the results screen. */
export function resultsScreen(
  model: ResultsModel,
  storageAvailable: boolean,
  actions: ResultsActions,
): Screen {
  const node = screenRoot('results');
  const list = new MenuList(
    [
      { label: 'Rematch', onSelect: actions.rematch },
      { label: 'Change fighter', onSelect: actions.changeFighter },
      { label: 'Main menu', onSelect: actions.mainMenu },
    ],
    'menu-list results-list',
    REMATCH_ARM_DELAY_MS,
  );
  const panel = element('div', 'results-panel');
  panel.append(
    element('h2', 'results-headline', model.headline),
    element('p', 'results-quip', `${model.quip} ${model.rounds[0]} - ${model.rounds[1]}`),
    buildPoints(model),
  );
  const note = storageNote(storageAvailable);
  if (note !== null) panel.append(note);
  panel.append(list.node);
  node.append(panel);
  return {
    name: 'results',
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      list.onKey(event);
    },
    dispose: () => list.dispose(),
  };
}
