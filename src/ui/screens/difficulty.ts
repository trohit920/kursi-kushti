/**
 * The difficulty ladder for Versus AI: four rungs, each with its name and a one-liner, climbing from
 * the bottom of the screen to the top of the list in order of office.
 */

import type { DifficultyId } from '../../core/ai/difficulty';
import { DIFFICULTY_NAMES, DIFFICULTY_ORDER, DIFFICULTY_QUIPS } from '../copy';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';
import { MenuList } from './menuList';

/** Builds the difficulty screen. */
export function difficultyScreen(
  onPick: (difficulty: DifficultyId) => void,
  onBack: () => void,
): Screen {
  const node = screenRoot('difficulty');
  const list = new MenuList(
    DIFFICULTY_ORDER.map((id) => ({
      label: DIFFICULTY_NAMES[id],
      note: DIFFICULTY_QUIPS[id],
      onSelect: () => onPick(id),
    })),
    'menu-list ladder',
  );
  node.append(
    backButton(onBack),
    element('h2', 'screen-heading', 'Pick your opposition'),
    list.node,
  );
  return {
    name: 'difficulty',
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') onBack();
      else list.onKey(event);
    },
  };
}
