/**
 * Turns a finished match into the result the progression rules score. The player is side 0, and the
 * health percent is taken from the final round, which the core leaves in place at match end.
 */

import { PERCENT_SCALE } from '../core/constants';
import type { MatchResult } from '../core/progression';
import type { MatchState } from '../core/types';
import type { MatchSetup } from './game';

/** Whole percent of health left, clamped to 0..100 and 0 when maximum is not positive. */
export function healthPercent(health: number, maxHealth: number): number {
  if (maxHealth <= 0) return 0;
  const pct = Math.trunc((health * PERCENT_SCALE) / maxHealth);
  return Math.min(PERCENT_SCALE, Math.max(0, pct));
}

/** Builds the scored result from the final state of a match. */
export function buildMatchResult(state: MatchState, setup: MatchSetup): MatchResult {
  const player = state.fighters[0];
  return {
    mode: setup.mode,
    playerFighterId: setup.fighterIds[0],
    opponentFighterId: setup.fighterIds[1],
    difficulty: setup.difficulty,
    playerWon: state.winner === 0,
    isDraw: state.isDraw,
    healthPct: healthPercent(player.health, player.maxHealth),
    roundsWon: state.roundWins[0],
    rules: setup.rules ?? 'classic',
  };
}
