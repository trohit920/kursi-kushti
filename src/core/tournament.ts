/**
 * A single-elimination bracket of eight as pure state: seven matches over three rounds, seats drawn
 * by seed, the player's matches climbing a difficulty tier each round. Matches between two AI
 * fighters are settled by a seeded coin weighted by each entrant's form, also drawn by seed. A full
 * simulation was measured first: a median of 5 to 12 ms a match with spikes past 40 ms, so three in
 * one frame would hitch. The coin takes microseconds and cannot favour a party: form ignores who
 * the fighter is.
 */

import { DIFFICULTY_LADDER, type DifficultyId } from './ai/difficulty';
import { drawDistinct, randomInt } from './rng';

/** Fighters in a bracket. */
export const BRACKET_SIZE = 8;
/** Matches in a bracket: everyone but the champion loses once. */
export const BRACKET_MATCHES = BRACKET_SIZE - 1;
/** Rounds in a bracket. */
export const BRACKET_ROUNDS = 3;
/** Index of the first match of each round. */
const ROUND_STARTS: readonly number[] = [0, 4, 6];
/** Lowest form an entrant can draw; the coin's weights are form against form. */
const FORM_MIN = 40;
/** How many different form values there are, up from FORM_MIN. */
const FORM_SPREAD = 21;

/** What starts a tournament; the roster holds ids that can be drawn as entrants. */
export interface TournamentConfig {
  seed: number;
  playerId: string;
  roster: readonly string[];
  difficulty: DifficultyId;
}

/** One match of the bracket; a null side is a seat waiting for an earlier winner. */
export interface BracketMatch {
  sides: [string | null, string | null];
  winner: 0 | 1 | null;
}

/** How a tournament stands. */
export type TournamentStatus = 'playing' | 'champion' | 'eliminated';

/** A rival the player beat, and the tier it happened on. */
export interface TournamentWin {
  fighterId: string;
  difficulty: DifficultyId;
}

/** All the state of a tournament between matches. */
export interface TournamentState {
  playerId: string;
  difficulty: DifficultyId;
  rngState: number;
  /** Each entrant's seeded form, the weight of the coin between two AI fighters. */
  forms: Record<string, number>;
  matches: BracketMatch[];
  beaten: TournamentWin[];
  status: TournamentStatus;
}

/** Raised when a roster cannot fill a bracket. */
export class TournamentRosterError extends Error {
  constructor(available: number) {
    super(`A bracket needs ${BRACKET_MATCHES} rivals but only ${available} are available`);
    this.name = 'TournamentRosterError';
  }
}

/** The round a match belongs to: 0 for quarter-finals up to 2 for the final. */
export function roundOfMatch(index: number): number {
  return ROUND_STARTS.reduce((round, start, candidate) => (index >= start ? candidate : round), 0);
}

/** The index of the match a winner moves on to, or null for the final. */
function parentOf(index: number): number | null {
  const round = roundOfMatch(index);
  const next = ROUND_STARTS[round + 1];
  if (next === undefined) return null;
  return next + Math.trunc((index - (ROUND_STARTS[round] ?? 0)) / 2);
}

/** The highest tier a Panchayat pick may climb to, so a gentle run stays gentle through the final. */
const GENTLE_TOP: DifficultyId = 'mla';

/**
 * The difficulty of a round: the pick for the opening round, then a tier up each round, up to PM.
 * A Panchayat pick stops at MLA.
 */
function tierOfRound(picked: DifficultyId, round: number): DifficultyId {
  const rung = DIFFICULTY_LADDER.indexOf(picked) + round;
  const topId =
    picked === 'panchayat' ? GENTLE_TOP : DIFFICULTY_LADDER[DIFFICULTY_LADDER.length - 1];
  const top = DIFFICULTY_LADDER.indexOf(topId ?? picked);
  return DIFFICULTY_LADDER[Math.min(rung, top)] ?? picked;
}

/** Copies the state's matches so a new state can change them. */
function copyMatches(matches: readonly BracketMatch[]): BracketMatch[] {
  return matches.map((match) => ({ ...match, sides: [...match.sides] }));
}

/** Writes a match's winner and moves them into their seat in the next round. */
function decide(matches: BracketMatch[], index: number, winner: 0 | 1): void {
  const match = matches[index];
  if (match === undefined) return;
  match.winner = winner;
  const parent = parentOf(index);
  const parentMatch = parent === null ? undefined : matches[parent];
  if (parentMatch !== undefined) {
    parentMatch.sides[(index - (ROUND_STARTS[roundOfMatch(index)] ?? 0)) % 2] = match.sides[winner];
  }
}

/** Flips the form-weighted coin between two entrants; returns the winning side and the next state. */
function flipCoin(
  forms: Readonly<Record<string, number>>,
  first: string,
  second: string,
  rngState: number,
): { winner: 0 | 1; rngState: number } {
  const firstForm = forms[first] ?? FORM_MIN;
  const secondForm = forms[second] ?? FORM_MIN;
  const draw = randomInt(rngState, firstForm + secondForm);
  return { winner: draw.value < firstForm ? 0 : 1, rngState: draw.state };
}

/** Settles, in order, every seated match the player is not in, so only their own ever waits. */
function settleOthers(state: TournamentState): TournamentState {
  const matches = copyMatches(state.matches);
  let rngState = state.rngState;
  matches.forEach((match, index) => {
    const [first, second] = match.sides;
    if (match.winner !== null || first === null || second === null) return;
    if (first === state.playerId || second === state.playerId) return;
    const flip = flipCoin(state.forms, first, second, rngState);
    rngState = flip.rngState;
    decide(matches, index, flip.winner);
  });
  return { ...state, matches, rngState };
}

/** Draws a form for each entrant. */
function drawForms(
  entrants: readonly string[],
  rngState: number,
): { forms: Record<string, number>; rngState: number } {
  const forms: Record<string, number> = {};
  let state = rngState;
  for (const id of entrants) {
    const draw = randomInt(state, FORM_SPREAD);
    forms[id] = FORM_MIN + draw.value;
    state = draw.state;
  }
  return { forms, rngState: state };
}

/** Builds the empty bracket with the entrants seated in the opening round. */
function seatEntrants(entrants: readonly string[]): BracketMatch[] {
  return Array.from({ length: BRACKET_MATCHES }, (_, index) => ({
    sides: [
      roundOfMatch(index) === 0 ? (entrants[index * 2] ?? null) : null,
      roundOfMatch(index) === 0 ? (entrants[index * 2 + 1] ?? null) : null,
    ],
    winner: null,
  }));
}

/** Starts a tournament: seats, forms and every AI quarter-final come from the seed. */
export function createTournament(config: TournamentConfig): TournamentState {
  const pool = config.roster.filter((id) => id !== config.playerId);
  if (pool.length < BRACKET_MATCHES) throw new TournamentRosterError(pool.length);
  const rivals = drawDistinct(pool, BRACKET_MATCHES, config.seed >>> 0);
  const seating = drawDistinct([config.playerId, ...rivals.picked], BRACKET_SIZE, rivals.state);
  const { forms, rngState } = drawForms(seating.picked, seating.state);
  return settleOthers({
    playerId: config.playerId,
    difficulty: config.difficulty,
    rngState,
    forms,
    matches: seatEntrants(seating.picked),
    beaten: [],
    status: 'playing',
  });
}

/** The index of the match the player is waiting for, or null once the run is over. */
export function playerMatchIndex(state: TournamentState): number | null {
  if (state.status !== 'playing') return null;
  const index = state.matches.findIndex(
    (match) => match.winner === null && match.sides.includes(state.playerId),
  );
  return index < 0 ? null : index;
}

/** The rival in the match the player is waiting for, or null once the run is over. */
export function playerOpponent(state: TournamentState): string | null {
  const index = playerMatchIndex(state);
  if (index === null) return null;
  const match = state.matches[index];
  return (match?.sides[0] === state.playerId ? match?.sides[1] : match?.sides[0]) ?? null;
}

/** The tier of the match the player is waiting for, or null once the run is over. */
export function playerMatchTier(state: TournamentState): DifficultyId | null {
  const index = playerMatchIndex(state);
  return index === null ? null : tierOfRound(state.difficulty, roundOfMatch(index));
}

/** Records the player's match: the winner moves on, the other matches settle and the run may end. */
export function recordPlayerMatch(state: TournamentState, playerWon: boolean): TournamentState {
  const index = playerMatchIndex(state);
  const opponent = playerOpponent(state);
  const tier = playerMatchTier(state);
  if (index === null || opponent === null || tier === null) return state;
  const matches = copyMatches(state.matches);
  const playerSide = matches[index]?.sides[0] === state.playerId ? 0 : 1;
  const opponentSide = playerSide === 0 ? 1 : 0;
  decide(matches, index, playerWon ? playerSide : opponentSide);
  const isFinal = parentOf(index) === null;
  return settleOthers({
    ...state,
    matches,
    beaten: playerWon ? [...state.beaten, { fighterId: opponent, difficulty: tier }] : state.beaten,
    status: !playerWon ? 'eliminated' : isFinal ? 'champion' : 'playing',
  });
}
