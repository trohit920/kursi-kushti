/**
 * The moment before a fight: both fighters by name, the keys each player uses, and the button that
 * starts it. Hotseat lists both layouts here, because hotseat has no on-screen keys.
 */

import type { KeyLayout } from '../../input/keyboard';
import { controlsRows } from '../keyNames';
import { REMATCH_ARM_DELAY_MS } from '../rematchGuard';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';
import { MenuList } from './menuList';

/** One player's column. */
export interface PreMatchSide {
  name: string;
  /** Null for the AI, who needs no keys. */
  layout: KeyLayout | null;
  /** Who plays this side: "Player 1", or the difficulty name for the AI. */
  owner: string;
}

/** What the pre-match screen shows. */
export interface PreMatchOptions {
  sides: readonly [PreMatchSide, PreMatchSide];
  /** A heading above the fighters in a run of fights, with an optional line; null for none. */
  banner: { title: string; note: string | null } | null;
  onFight(): void;
  /** Null when this moment cannot be left. */
  onBack: (() => void) | null;
}

/** Builds a player's column: owner, fighter name and key list. */
function buildSide(side: PreMatchSide, index: number): HTMLElement {
  const column = element('div', `prematch-side side-${index}`);
  column.append(
    element('p', 'prematch-owner', side.owner),
    element('h2', 'prematch-name', side.name),
  );
  if (side.layout !== null) column.append(buildControls(side.layout));
  return column;
}

/** Builds a key list from a real layout. */
function buildControls(layout: KeyLayout): HTMLElement {
  const list = element('dl', 'controls-list');
  for (const row of controlsRows(layout)) {
    const line = element('div', 'controls-row');
    line.append(element('dt', '', row.action), element('dd', '', row.keys));
    list.append(line);
  }
  return list;
}

/** Builds the heading of a fight in a run. */
function buildBanner(banner: NonNullable<PreMatchOptions['banner']>): HTMLElement {
  const block = element('div', 'prematch-banner');
  block.append(element('h2', 'prematch-banner-title', banner.title));
  if (banner.note !== null) block.append(element('p', 'prematch-banner-note', banner.note));
  return block;
}

/** Builds the pre-match screen. */
export function preMatchScreen(options: PreMatchOptions): Screen {
  const node = screenRoot('prematch');
  const fight = new MenuList(
    [{ label: 'Fight!', onSelect: options.onFight }],
    'menu-list fight-list',
    REMATCH_ARM_DELAY_MS,
  );
  if (options.onBack !== null) node.append(backButton(options.onBack));
  if (options.banner !== null) node.append(buildBanner(options.banner));
  node.append(buildSide(options.sides[0], 0), buildSide(options.sides[1], 1), fight.node);
  return {
    name: 'prematch',
    node,
    onShown: () => fight.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') options.onBack?.();
      else fight.onKey(event);
    },
    dispose: () => fight.dispose(),
  };
}
