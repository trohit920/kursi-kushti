import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, type DifficultyId } from '../../src/core/ai/difficulty';
import { PERFECT_BLOCK_WINDOW_TICKS } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type GameEvent, type MatchState, NO_INPUT } from '../../src/core/types';
import { MATCH_TICK_BUDGET } from './balanceHarness';
import { createCasualHuman } from './casualHuman';
import { skipIntro } from './helpers';

const SEEDS = Array.from({ length: 30 }, (_, index) => index + 1);
const PAIRS: Array<[string, string]> = [
  ['mody', 'cyber'],
  ['rahool', 'palti'],
  ['anna', 'tez'],
  ['cyber', 'mody'],
];
const AI_SEED_OFFSET = 100;
/** Inclusive win-count bands out of 30 seeds: 90%+, 75%+, 40 to 60%, 15 to 35%. */
const CASUAL_WIN_BANDS: Array<[DifficultyId, number, number]> = [
  ['panchayat', 27, 30],
  ['mla', 23, 30],
  ['cm', 12, 18],
  ['pm', 5, 10],
];
const GAP = 90;
const MIDDLE = 800;
const PRESS_TICKS = 900;
const BLOCK_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MIN_FIRST_PARRY_TICKS = PERFECT_BLOCK_WINDOW_TICKS;
const MIN_PANCHAYAT_ATTACK_SPACING_TICKS = 40;
const MAX_PANCHAYAT_BLOCK_PCT = 5;
const MAX_PANCHAYAT_METER_PCT = 10;

/** Wins of the casual player over the fixed seeds against the AI at one tier. */
function casualWins(tier: DifficultyId, spamMeter = false): number {
  let wins = 0;
  for (const seed of SEEDS) {
    const ids = PAIRS[seed % PAIRS.length] as [string, string];
    const player = createCasualHuman(seed, { spamMeter });
    let state = createMatch({ fighterIds: ids, seed });
    let memory = createAiMemory(seed + AI_SEED_OFFSET);
    for (let i = 0; i < MATCH_TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
      const ai = decideAi(state, 1, DIFFICULTIES[tier], memory);
      memory = ai.memory;
      state = stepMatch(state, [player(state), ai.input]);
    }
    if (state.winner === 0) wins += 1;
  }
  return wins;
}

/** A fight with both fighters in punch range in the middle of the arena. */
function closeFight(seed: number): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed }));
  const first = { ...state.fighters[0], x: MIDDLE - GAP / 2 };
  const second = { ...state.fighters[1], x: MIDDLE + GAP / 2 };
  return { ...state, fighters: [first, second] };
}

/** Events of the AI (side 1) answering a foe that punches whenever it can. */
function eventsAgainstPuncher(tier: DifficultyId, seed: number): GameEvent[] {
  let state = closeFight(seed);
  let memory = createAiMemory(seed);
  const events: GameEvent[] = [];
  for (let i = 0; i < PRESS_TICKS; i++) {
    const ai = decideAi(state, 1, { ...DIFFICULTIES[tier], attackPct: 0 }, memory);
    memory = ai.memory;
    state = stepMatch(state, [{ ...NO_INPUT, punch: i % 8 === 0 }, ai.input]);
    events.push(...state.events);
  }
  return events;
}

/** Ticks on which the AI (side 1) starts a punch against a foe that stands still. */
function pressTicks(tier: DifficultyId, seed: number): number[] {
  let state = closeFight(seed);
  let memory = createAiMemory(seed);
  const ticks: number[] = [];
  for (let i = 0; i < PRESS_TICKS; i++) {
    const ai = decideAi(state, 1, { ...DIFFICULTIES[tier], attackPct: 100 }, memory);
    memory = ai.memory;
    if (ai.input.punch) ticks.push(state.tick);
    state = stepMatch(state, [NO_INPUT, ai.input]);
  }
  return ticks;
}

describe('a casual player against each tier', () => {
  it.each(CASUAL_WIN_BANDS)('wins against %s between %i and %i of 30 seeds', (tier, low, high) => {
    const wins = casualWins(tier);
    expect(wins).toBeGreaterThanOrEqual(low);
    expect(wins).toBeLessThanOrEqual(high);
  });
});

describe('a casual player who spams the meter moves', () => {
  it.each(CASUAL_WIN_BANDS)('wins against %s between %i and %i of 30 seeds', (tier, low, high) => {
    const wins = casualWins(tier, true);
    expect(wins).toBeGreaterThanOrEqual(low);
    expect(wins).toBeLessThanOrEqual(high);
  });
});

describe('the easy tiers are slow to answer', () => {
  it.each(['panchayat', 'mla'] as DifficultyId[])('%s never lands a perfect block', (tier) => {
    for (const seed of BLOCK_SEEDS) {
      const perfect = eventsAgainstPuncher(tier, seed).filter((e) => e.type === 'perfectBlock');
      expect(perfect).toHaveLength(0);
    }
  });

  it.each(['panchayat', 'mla'] as DifficultyId[])('%s waits before the first parry', (tier) => {
    const attacking = stepMatch(closeFight(1), [{ ...NO_INPUT, punch: true }, NO_INPUT]);
    let state = attacking;
    let memory = createAiMemory(1);
    const params = { ...DIFFICULTIES[tier], blockPct: 100, attackPct: 0 };
    let firstParry = Number.POSITIVE_INFINITY;
    for (let i = 0; i < PRESS_TICKS && firstParry === Number.POSITIVE_INFINITY; i++) {
      const ai = decideAi(state, 1, params, memory);
      memory = ai.memory;
      if (ai.input.parry) firstParry = i;
      state = stepMatch(state, [NO_INPUT, ai.input]);
    }
    expect(firstParry).toBeGreaterThanOrEqual(MIN_FIRST_PARRY_TICKS);
  });

  it('panchayat leaves a pause between its attacks', () => {
    for (const seed of BLOCK_SEEDS) {
      const ticks = pressTicks('panchayat', seed);
      expect(ticks.length).toBeGreaterThan(1);
      for (let i = 1; i < ticks.length; i++) {
        expect((ticks[i] ?? 0) - (ticks[i - 1] ?? 0)).toBeGreaterThanOrEqual(
          MIN_PANCHAYAT_ATTACK_SPACING_TICKS,
        );
      }
    }
  });

  it('panchayat barely blocks and rarely spends meter', () => {
    expect(DIFFICULTIES.panchayat.blockPct).toBeLessThanOrEqual(MAX_PANCHAYAT_BLOCK_PCT);
    expect(DIFFICULTIES.panchayat.meterPct).toBeLessThanOrEqual(MAX_PANCHAYAT_METER_PCT);
  });
});
