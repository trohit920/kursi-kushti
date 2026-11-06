/**
 * The local leaderboard: the best wins on this device, as a ranked table. It only ever reads the
 * save it is given.
 */

import { type CustomFighterSpec, resolveFighterDef } from '../../core/customFighter';
import type { LeaderboardEntry } from '../../core/progression';
import { DIFFICULTY_NAMES, LEADERBOARD_EMPTY, LEADERBOARD_HEADING, RETIRED_FIGHTER } from '../copy';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';

/** Column headings of the table, in order. */
const COLUMNS: readonly string[] = ['#', 'Fighter', 'Opposition', 'Approval', 'Score'];

/** Builds one table row. */
function buildRow(cells: readonly string[], cellTag: 'td' | 'th'): HTMLElement {
  const row = document.createElement('tr');
  row.append(...cells.map((cell) => element(cellTag, '', cell)));
  return row;
}

/** Builds the table of entries. */
function buildTable(
  entries: readonly LeaderboardEntry[],
  customs: readonly CustomFighterSpec[],
): HTMLElement {
  const table = element('table', 'leaderboard');
  const head = element('thead', '');
  head.append(buildRow(COLUMNS, 'th'));
  const body = element('tbody', '');
  body.append(
    ...entries.map((entry, index) =>
      buildRow(
        [
          String(index + 1),
          resolveFighterDef(customs, entry.fighterId)?.name ?? RETIRED_FIGHTER,
          DIFFICULTY_NAMES[entry.difficulty],
          String(entry.approval),
          String(entry.score),
        ],
        'td',
      ),
    ),
  );
  table.append(head, body);
  return table;
}

/** Builds the leaderboard screen. */
export function leaderboardScreen(
  entries: readonly LeaderboardEntry[],
  customs: readonly CustomFighterSpec[],
  onBack: () => void,
): Screen {
  const node = screenRoot('leaderboard');
  const back = backButton(onBack);
  const content =
    entries.length === 0
      ? element('p', 'leaderboard-empty', LEADERBOARD_EMPTY)
      : buildTable(entries, customs);
  node.append(back, element('h2', 'screen-heading', LEADERBOARD_HEADING), content);
  return {
    name: 'leaderboard',
    node,
    onShown: () => back.focus(),
    onKey: (event) => {
      if (event.code === 'Escape' || event.code === 'KeyJ') onBack();
    },
  };
}
