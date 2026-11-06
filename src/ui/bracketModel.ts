/**
 * Pure view-model of the bracket screen: three columns of matches, who sits where, who won, which
 * match the player is waiting for and how to label it. It only reads the tournament state.
 */

import {
  BRACKET_ROUNDS,
  type BracketMatch,
  playerMatchIndex,
  playerMatchTier,
  roundOfMatch,
  type TournamentState,
} from '../core/tournament';
import { BRACKET_ROUND_NAMES, BRACKET_STAGE_NAMES, DIFFICULTY_NAMES } from './copy';

/** How a seat came out of its match. */
export type SeatOutcome = 'won' | 'lost' | 'open';

/** One seat in a match; a null name is still waiting for an earlier winner. */
export interface SeatModel {
  name: string | null;
  isPlayer: boolean;
  outcome: SeatOutcome;
}

/** One match on screen. */
export interface MatchModel {
  sides: [SeatModel, SeatModel];
  /** True for the match the player is waiting for. */
  isCurrent: boolean;
}

/** One column of the bracket. */
export interface RoundModel {
  title: string;
  matches: MatchModel[];
}

/** What the bracket screen shows. */
export interface BracketModel {
  rounds: RoundModel[];
  /** The player's next match, such as "Semi-final on CM"; null once the run is over. */
  nextLabel: string | null;
}

/** Builds one seat. */
function seatModel(
  match: BracketMatch,
  side: 0 | 1,
  state: TournamentState,
  nameOf: (id: string) => string,
): SeatModel {
  const id = match.sides[side];
  let outcome: SeatOutcome = 'open';
  if (match.winner !== null) outcome = match.winner === side ? 'won' : 'lost';
  return { name: id === null ? null : nameOf(id), isPlayer: id === state.playerId, outcome };
}

/** Labels the player's next match. */
function nextLabel(state: TournamentState): string | null {
  const index = playerMatchIndex(state);
  const tier = playerMatchTier(state);
  if (index === null || tier === null) return null;
  return `${BRACKET_STAGE_NAMES[roundOfMatch(index)] ?? ''} on ${DIFFICULTY_NAMES[tier]}`;
}

/** Works out the bracket screen from the tournament; nameOf turns a fighter id into its name. */
export function bracketModel(state: TournamentState, nameOf: (id: string) => string): BracketModel {
  const current = playerMatchIndex(state);
  const rounds: RoundModel[] = Array.from({ length: BRACKET_ROUNDS }, (_, round) => ({
    title: BRACKET_ROUND_NAMES[round] ?? '',
    matches: [],
  }));
  state.matches.forEach((match, index) => {
    rounds[roundOfMatch(index)]?.matches.push({
      sides: [seatModel(match, 0, state, nameOf), seatModel(match, 1, state, nameOf)],
      isCurrent: index === current,
    });
  });
  return { rounds, nextLabel: nextLabel(state) };
}
