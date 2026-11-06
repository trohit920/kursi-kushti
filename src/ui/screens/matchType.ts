/**
 * The match type menu: six ways to fight, each with its one-line rule, and a backdrop that changes
 * to hint at the arena as focus moves. A type that cannot start stays visible and, when pressed,
 * says why instead of doing anything.
 */

import {
  MATCH_TYPE_ORDER,
  MATCH_TYPES,
  type MatchMode,
  type MatchTypeId,
  matchTypeBlock,
} from '../../core/matchTypes';
import { MATCH_TYPE_BLOCKED_LINES, MATCH_TYPE_HEADING, MATCH_TYPE_TAGS } from '../copy';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';
import { type MenuItem, MenuList } from './menuList';

/** What the screen needs from the rest of the app. */
export interface MatchTypeOptions {
  mode: MatchMode;
  onPick(id: MatchTypeId): void;
  onBack(): void;
}

/** Builds the match type screen. */
export function matchTypeScreen(options: MatchTypeOptions): Screen {
  const node = screenRoot('matchtype');
  const status = element('p', 'matchtype-status');
  status.setAttribute('role', 'status');
  const items: MenuItem[] = MATCH_TYPE_ORDER.map((id) => {
    const type = MATCH_TYPES[id];
    const block = matchTypeBlock(id, options.mode);
    const item: MenuItem = {
      label: type.name,
      note: type.rule,
      onFocus: () => {
        node.dataset.arena = type.arena;
        status.textContent = '';
      },
      onSelect: () => {
        if (block === null) options.onPick(id);
        else status.textContent = `${type.name} ${MATCH_TYPE_BLOCKED_LINES[block]}`;
      },
    };
    return block === null ? item : { ...item, tag: MATCH_TYPE_TAGS[block] };
  });
  const list = new MenuList(items, 'menu-list matchtype-list');
  node.dataset.arena = MATCH_TYPES.classic.arena;
  node.append(
    backButton(options.onBack),
    element('h2', 'screen-heading', MATCH_TYPE_HEADING),
    list.node,
    status,
  );
  return {
    name: 'matchtype',
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') options.onBack();
      else list.onKey(event);
    },
  };
}
