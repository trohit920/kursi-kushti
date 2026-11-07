import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, type DifficultyId } from '../../src/core/ai/difficulty';
import { ROUND_TICKS, TICKS_PER_SECOND } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { NO_INPUT } from '../../src/core/types';
import { MATCH_TICK_BUDGET } from './balanceHarness';
import { human } from './scriptedHuman';

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);
const FIGHTERS: [string, string] = ['mody', 'cyber'];
const HALF_SEEDS = 10;
const FIRST_ROUND_GRACE_SECONDS = 25;
const HUMAN_SEEDS = Array.from({ length: 10 }, (_, index) => index + 1);
const AI_SEED_OFFSET = 100;
const MIN_WINS: Array<[DifficultyId, DifficultyId, number]> = [
  ['mla', 'panchayat', 13],
  ['cm', 'mla', 12],
  ['pm', 'cm', 11],
];
const HUMAN_MIN_WINS: Array<[DifficultyId, number]> = [
  ['panchayat', 9],
  ['mla', 7],
];

/** Wins of the stronger tier over 20 seeds, seating it on each side for half of them. */
function strongerWins(strong: DifficultyId, weak: DifficultyId): number {
  let wins = 0;
  for (const seed of SEEDS) {
    const strongSide = seed <= HALF_SEEDS ? 0 : 1;
    const ids: [string, string] = strongSide === 0 ? FIGHTERS : [FIGHTERS[1], FIGHTERS[0]];
    const result = playAiMatchTiers(ids, strongSide === 0 ? [strong, weak] : [weak, strong], seed);
    if (result === strongSide) wins += 1;
  }
  return wins;
}

/** Plays a match where each side has its own tier; returns the winning side. */
function playAiMatchTiers(
  ids: [string, string],
  tiers: [DifficultyId, DifficultyId],
  seed: number,
): 0 | 1 | null {
  let state = createMatch({ fighterIds: ids, seed });
  let first = createAiMemory(seed);
  let second = createAiMemory(seed + AI_SEED_OFFSET);
  for (let i = 0; i < MATCH_TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
    const a = decideAi(state, 0, DIFFICULTIES[tiers[0]], first);
    const b = decideAi(state, 1, DIFFICULTIES[tiers[1]], second);
    first = a.memory;
    second = b.memory;
    state = stepMatch(state, [a.input, b.input]);
  }
  return state.winner;
}

describe('difficulty ladder', () => {
  it.each(MIN_WINS)('%s beats %s in at least %i of 20 seeds', (strong, weak, minimum) => {
    const wins = strongerWins(strong, weak);
    expect(wins).toBeGreaterThanOrEqual(minimum);
  });

  it('keeps every tier ordered by every field', () => {
    const order: DifficultyId[] = ['panchayat', 'mla', 'cm', 'pm'];
    for (let i = 1; i < order.length; i++) {
      const weak = DIFFICULTIES[order[i - 1] as DifficultyId];
      const strong = DIFFICULTIES[order[i] as DifficultyId];
      expect(strong.decisionIntervalTicks).toBeLessThan(weak.decisionIntervalTicks);
      expect(strong.attackPct).toBeGreaterThan(weak.attackPct);
      expect(strong.blockPct).toBeGreaterThan(weak.blockPct);
      expect(strong.dodgePct).toBeGreaterThan(weak.dodgePct);
      expect(strong.comboPct).toBeGreaterThanOrEqual(weak.comboPct);
      expect(strong.meterPct).toBeGreaterThan(weak.meterPct);
      expect(strong.strafePct).toBeGreaterThan(weak.strafePct);
      expect(strong.reactionTicks).toBeLessThanOrEqual(weak.reactionTicks);
      expect(strong.pauseTicks).toBeLessThanOrEqual(weak.pauseTicks);
    }
  });
});

describe('lower rungs are beatable by new players', () => {
  it('a do-nothing player survives the first round at panchayat', () => {
    const graceTicks = FIRST_ROUND_GRACE_SECONDS * TICKS_PER_SECOND;
    expect(graceTicks).toBeLessThan(ROUND_TICKS);
    for (const seed of HUMAN_SEEDS) {
      let state = createMatch({ fighterIds: FIGHTERS, seed });
      let memory = createAiMemory(seed + AI_SEED_OFFSET);
      let fightTicks = 0;
      while (fightTicks < graceTicks && state.phase !== 'matchEnd') {
        const ai = decideAi(state, 1, DIFFICULTIES.panchayat, memory);
        memory = ai.memory;
        if (state.phase === 'fight') fightTicks += 1;
        state = stepMatch(state, [NO_INPUT, ai.input]);
        expect(state.fighters[0].health).toBeGreaterThan(0);
      }
      expect(fightTicks).toBe(graceTicks);
    }
  });

  it.each(HUMAN_MIN_WINS)(
    'a scripted human beats %s in at least %i of 10 seeds',
    (tier, minimum) => {
      let wins = 0;
      for (const seed of HUMAN_SEEDS) {
        let state = createMatch({ fighterIds: FIGHTERS, seed });
        let memory = createAiMemory(seed + AI_SEED_OFFSET);
        for (let i = 0; i < MATCH_TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
          const ai = decideAi(state, 1, DIFFICULTIES[tier], memory);
          memory = ai.memory;
          state = stepMatch(state, [human(state), ai.input]);
        }
        if (state.winner === 0) wins += 1;
      }
      expect(wins).toBeGreaterThanOrEqual(minimum);
    },
  );
});
