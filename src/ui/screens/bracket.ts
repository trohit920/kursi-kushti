/**
 * The tournament bracket: three columns of matches, with the player's name picked out, winners in
 * bold, losers struck through and the match waiting for the player marked. One button moves on, and
 * it waits out the arm delay so keys mashed at the end of a fight do nothing.
 */

import type { BracketModel, MatchModel, SeatModel } from '../bracketModel';
import { REMATCH_ARM_DELAY_MS } from '../rematchGuard';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';
import { MenuList } from './menuList';

/** Shown in a seat still waiting for an earlier winner. */
const OPEN_SEAT = '...';

/** What the bracket screen needs from the rest of the app. */
export interface BracketOptions {
  model: BracketModel;
  heading: string;
  /** A line under the heading, such as a recount; null for none. */
  note: string | null;
  actionLabel: string;
  onAction(): void;
  /** Null once the run cannot be left. */
  onBack: (() => void) | null;
}

/** Builds one seat of a match. */
function buildSeat(seat: SeatModel): HTMLElement {
  const row = element('div', `bracket-seat ${seat.outcome}`, seat.name ?? OPEN_SEAT);
  row.classList.toggle('player', seat.isPlayer);
  row.classList.toggle('empty', seat.name === null);
  return row;
}

/** Builds one match card. */
function buildMatch(match: MatchModel): HTMLElement {
  const card = element('div', 'bracket-match');
  card.classList.toggle('current', match.isCurrent);
  card.append(buildSeat(match.sides[0]), buildSeat(match.sides[1]));
  return card;
}

/** Builds the bracket screen. */
export function bracketScreen(options: BracketOptions): Screen {
  const node = screenRoot('bracket');
  const list = new MenuList(
    [{ label: options.actionLabel, onSelect: options.onAction }],
    'menu-list bracket-action',
    REMATCH_ARM_DELAY_MS,
  );
  const header = element('header', 'bracket-bar');
  if (options.onBack !== null) header.append(backButton(options.onBack));
  header.append(element('h2', 'screen-heading bracket-title', options.heading));
  const columns = element('div', 'bracket-columns');
  for (const round of options.model.rounds) {
    const column = element('section', 'bracket-round');
    column.append(element('h3', 'bracket-round-title', round.title));
    const matches = element('div', 'bracket-round-matches');
    matches.append(...round.matches.map(buildMatch));
    column.append(matches);
    columns.append(column);
  }
  node.append(header);
  if (options.note !== null) {
    const note = element('p', 'bracket-note', options.note);
    note.setAttribute('role', 'status');
    node.append(note);
  }
  node.append(columns, list.node);
  return {
    name: 'bracket',
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') options.onBack?.();
      else list.onKey(event);
    },
    dispose: () => list.dispose(),
  };
}
