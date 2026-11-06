/**
 * Turns the events of a simulation step into HUD callouts: move names, PERFECT!, GUARD BREAK!, combo
 * counts and the moments of the match modes. It is pure; the Hud decides how and where the text appears.
 */

import { getMove } from '../core/data/moves';
import type { GameEvent, MatchState } from '../core/types';
import { ITEM_LABELS } from './copy';

/** Fewest landed hits in a row that earns a combo callout. */
export const COMBO_CALLOUT_MIN_HITS = 3;

/** How a callout is styled: a large move name, a short reaction, or the running combo count. */
export type CalloutKind = 'move' | 'reaction' | 'combo';

/** One piece of callout text and the fighter side it belongs to. */
export interface EventCallout {
  kind: CalloutKind;
  side: 0 | 1;
  text: string;
}

/** Upper-case display name of a fighter's special or super. */
function moveName(state: MatchState, side: 0 | 1, slot: 'special' | 'super'): string {
  const def = state.defs[side];
  return getMove(slot === 'super' ? def.superMoveId : def.specialMoveId).name.toUpperCase();
}

/** The callout one event produces, or null when it produces none. */
export function eventCalloutFor(event: GameEvent, state: MatchState): EventCallout | null {
  switch (event.type) {
    case 'specialStart':
      return { kind: 'move', side: event.fighter, text: moveName(state, event.fighter, 'special') };
    case 'superStart':
      return { kind: 'move', side: event.fighter, text: moveName(state, event.fighter, 'super') };
    case 'perfectBlock':
      return { kind: 'reaction', side: event.defender, text: 'PERFECT!' };
    case 'guardBreak':
      return { kind: 'reaction', side: event.defender, text: 'GUARD BREAK!' };
    case 'hit': {
      const hits = state.fighters[event.attacker].comboHits;
      if (event.blocked || hits < COMBO_CALLOUT_MIN_HITS) return null;
      return { kind: 'combo', side: event.attacker, text: `${hits} HIT COMBO` };
    }
    case 'itemPickup':
      return {
        kind: 'reaction',
        side: event.fighter,
        text: `${ITEM_LABELS[event.item].toUpperCase()}!`,
      };
    case 'itemSpent':
      return {
        kind: 'reaction',
        side: event.fighter,
        text: `${ITEM_LABELS[event.item].toUpperCase()} BROKE!`,
      };
    case 'tableBreak':
      return { kind: 'reaction', side: event.fighter, text: 'THROUGH THE TABLE!' };
    case 'fighterRise':
      return { kind: 'reaction', side: event.fighter, text: 'BACK UP!' };
    default:
      return null;
  }
}

/** Callouts for one step's events; state is the match state after that step. */
export function calloutsForEvents(events: readonly GameEvent[], state: MatchState): EventCallout[] {
  const callouts: EventCallout[] = [];
  for (const event of events) {
    const callout = eventCalloutFor(event, state);
    if (callout !== null) callouts.push(callout);
  }
  return callouts;
}
