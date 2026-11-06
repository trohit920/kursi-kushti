/** Test harness that plays seeded AI-versus-AI matches and reports the winner and round lengths. */

import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, type DifficultyId } from '../../src/core/ai/difficulty';
import { INTRO_TICKS, MAX_ROUNDS, ROUND_END_TICKS, ROUND_TICKS } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';

/** Ticks after which a match that has not ended is treated as stuck. */
export const MATCH_TICK_BUDGET = MAX_ROUNDS * (INTRO_TICKS + ROUND_TICKS + ROUND_END_TICKS);

/** Offset between the two AI generator seeds of one match. */
const SECOND_AI_SEED_OFFSET = 100;

/** Outcome of one AI-versus-AI match. */
export interface AiMatchResult {
  finished: boolean;
  winner: 0 | 1 | null;
  /** Fight-phase ticks of each round, in order. */
  roundTicks: number[];
}

/** Plays one match with both sides driven by the AI at the given difficulty. */
export function playAiMatch(
  ids: [string, string],
  difficulty: DifficultyId,
  seed: number,
): AiMatchResult {
  const params = DIFFICULTIES[difficulty];
  let state = createMatch({ fighterIds: ids, seed });
  let first = createAiMemory(seed);
  let second = createAiMemory(seed + SECOND_AI_SEED_OFFSET);
  const roundTicks: number[] = [];
  let fightTicks = 0;
  for (let i = 0; i < MATCH_TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
    const a = decideAi(state, 0, params, first);
    const b = decideAi(state, 1, params, second);
    first = a.memory;
    second = b.memory;
    if (state.phase === 'fight') fightTicks += 1;
    state = stepMatch(state, [a.input, b.input]);
    if (state.events.some((event) => event.type === 'roundEnd')) {
      roundTicks.push(fightTicks);
      fightTicks = 0;
    }
  }
  return { finished: state.phase === 'matchEnd', winner: state.winner, roundTicks };
}

/** Median of a non-empty list of numbers (mean of the middle pair for an even count). */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.trunc(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  return Math.trunc(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
}
