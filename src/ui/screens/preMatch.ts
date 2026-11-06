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

/** Says whether the fight can start with the devices at hand, and when that changes. */
export interface PreMatchGate {
  /** True while the fight must not start, with the reason on screen. */
  blocked(): boolean;
  /** Calls back when the answer may have changed; returns the way to stop listening. */
  subscribe(listener: () => void): () => void;
}

const GATE_MESSAGE = '2 Players needs a keyboard or two gamepads.';
const TOUCH_LINE = 'Left stick walks. Tap Jump, Punch, Kick, Special, Super or Parry.';

/** What the pre-match screen shows. */
export interface PreMatchOptions {
  sides: readonly [PreMatchSide, PreMatchSide];
  /** A heading above the fighters in a run of fights, with an optional line; null for none. */
  banner: { title: string; note: string | null } | null;
  onFight(): void;
  /** Null when this moment cannot be left. */
  onBack: (() => void) | null;
  /** Blocks Fight while the devices cannot play this match; absent means never blocked. */
  gate?: PreMatchGate;
}

/** Builds a player's column: owner, fighter name and key list. */
function buildSide(side: PreMatchSide, index: number): HTMLElement {
  const column = element('div', `prematch-side side-${index}`);
  column.append(
    element('p', 'prematch-owner', side.owner),
    element('h2', 'prematch-name', side.name),
  );
  if (index === 0) column.append(element('p', 'prematch-touch-line', TOUCH_LINE));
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
  const gate = options.gate;
  if (options.sides[1].layout === null) node.classList.add('vs-ai');
  const fight = new MenuList(
    [
      {
        label: 'Fight!',
        onSelect: () => (gate?.blocked() === true ? undefined : options.onFight()),
      },
    ],
    'menu-list fight-list',
    REMATCH_ARM_DELAY_MS,
  );
  const message = element('p', 'prematch-gate', GATE_MESSAGE);
  message.setAttribute('role', 'status');
  const refresh = (): void => {
    const blocked = gate?.blocked() === true;
    message.hidden = !blocked;
    fight.node.hidden = blocked;
  };
  refresh();
  const stop = gate?.subscribe(refresh);
  if (options.onBack !== null) node.append(backButton(options.onBack));
  if (options.banner !== null) node.append(buildBanner(options.banner));
  node.append(buildSide(options.sides[0], 0), buildSide(options.sides[1], 1), message, fight.node);
  return {
    name: 'prematch',
    node,
    onShown: () => fight.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') options.onBack?.();
      else fight.onKey(event);
    },
    dispose: () => {
      stop?.();
      fight.dispose();
    },
  };
}
