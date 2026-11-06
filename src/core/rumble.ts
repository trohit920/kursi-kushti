/**
 * Rally Rumble as pure sequence state over ordinary one-round matches: five rivals sampled by seed,
 * with the player's health and meters carried from fight to fight and a small heal between. The
 * match core never hears of it; this file only decides who is next and what the player brings.
 */

import type { DifficultyId } from './ai/difficulty';
import { PERCENT_SCALE } from './constants';
import { drawDistinct } from './rng';
import type { CarriedFighter, MatchState } from './types';

/** Rivals in one rumble. */
export const RUMBLE_OPPONENTS = 5;
/** Share of maximum health restored between fights, in percent. */
export const RUMBLE_HEAL_PCT = 15;

/** What starts a rumble; the roster holds ids that can be drawn as rivals. */
export interface RumbleConfig {
  seed: number;
  playerId: string;
  roster: readonly string[];
  difficulty: DifficultyId;
}

/** How a rumble stands. */
export type RumbleStatus = 'fighting' | 'won' | 'lost';

/** All the state of a rumble between fights. */
export interface RumbleState {
  playerId: string;
  difficulty: DifficultyId;
  opponents: string[];
  /** Index of the fight being played or next up. */
  fightIndex: number;
  /** What the player starts the next fight with; null means fresh. */
  carried: CarriedFighter | null;
  beaten: string[];
  status: RumbleStatus;
}

/** The parts of a finished match the rumble reads. */
export type FinishedFight = Pick<MatchState, 'winner' | 'fighters'>;

/** Raised when a roster cannot fill a rumble's card. */
export class RumbleRosterError extends Error {
  constructor(available: number) {
    super(`A rumble needs ${RUMBLE_OPPONENTS} rivals but only ${available} are available`);
    this.name = 'RumbleRosterError';
  }
}

/** Starts a rumble with its rivals drawn from the seed. */
export function createRumble(config: RumbleConfig): RumbleState {
  const pool = config.roster.filter((id) => id !== config.playerId);
  if (pool.length < RUMBLE_OPPONENTS) throw new RumbleRosterError(pool.length);
  const opponents = drawDistinct(pool, RUMBLE_OPPONENTS, config.seed >>> 0).picked;
  return {
    playerId: config.playerId,
    difficulty: config.difficulty,
    opponents,
    fightIndex: 0,
    carried: null,
    beaten: [],
    status: 'fighting',
  };
}

/** The rival up next, or null once the run is over. */
export function rumbleOpponent(state: RumbleState): string | null {
  if (state.status !== 'fighting') return null;
  return state.opponents[state.fightIndex] ?? null;
}

/** What the player keeps for the next fight: health plus the heal, meters, and a spent passive save. */
function carryFrom(match: FinishedFight): CarriedFighter {
  const player = match.fighters[0];
  const heal = Math.trunc((player.maxHealth * RUMBLE_HEAL_PCT) / PERCENT_SCALE);
  return {
    health: Math.min(player.maxHealth, player.health + heal),
    special: player.special,
    super: player.super,
    usedFamilySeat: player.passive.usedFamilySeat,
  };
}

/**
 * Records a finished fight. Any loss ends the run, and so does a double KO, since the player fell too.
 * A level time-out leaves the player standing and the rival out of time, so it counts as beaten.
 */
export function recordRumbleFight(state: RumbleState, match: FinishedFight): RumbleState {
  const opponent = rumbleOpponent(state);
  if (opponent === null) return state;
  const fell = match.winner === 1 || match.fighters[0].health <= 0;
  if (fell) return { ...state, status: 'lost' };
  const fightIndex = state.fightIndex + 1;
  return {
    ...state,
    fightIndex,
    carried: carryFrom(match),
    beaten: [...state.beaten, opponent],
    status: fightIndex >= state.opponents.length ? 'won' : 'fighting',
  };
}
