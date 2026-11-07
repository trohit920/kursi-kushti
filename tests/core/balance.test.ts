import { beforeAll, describe, expect, it } from 'vitest';
import type { DifficultyId } from '../../src/core/ai/difficulty';
import { TICKS_PER_SECOND } from '../../src/core/constants';
import { type AiMatchResult, median, playAiMatch } from './balanceHarness';
import { PARTY_OF, ROSTER_IDS } from './helpers';

const SEED = 42;
/** Seed bases of the round robin, far apart so the roster cannot be tuned to one run of seeds. */
const SEED_BASES = [SEED, 2000];
const MATCHES_PER_BASE = 3;
const MATCHES_PER_PAIR = SEED_BASES.length * MATCHES_PER_BASE;
const MIN_WIN_PCT = 25;
const MAX_WIN_PCT = 75;
const PERCENT = 100;
const MIN_ROUND_SECONDS = 25;
const MAX_ROUND_SECONDS = 50;
const ROUND_SEEDS = [SEED, SEED + 1, SEED + 2, SEED + 3];
const SUITE_TIMEOUT_MS = 120000;
/** Win-rate points a party may sit above or below the median party before it counts as favoured or handicapped, not noise. */
const PARTY_NOISE_PCT = 10;

/** Ordered pairs of two different fighters, in roster order. */
const ORDERED_PAIRS: Array<[string, string]> = ROSTER_IDS.flatMap((first) =>
  ROSTER_IDS.filter((second) => second !== first).map((second): [string, string] => [
    first,
    second,
  ]),
);

/** Fighter-versus-next-fighter ring in both seat orders, so each roster member opens on each side. */
const RING_PAIRS: Array<[string, string]> = ROSTER_IDS.flatMap((first, index) => {
  const second = ROSTER_IDS[(index + 1) % ROSTER_IDS.length] ?? first;
  return [
    [first, second],
    [second, first],
  ] as Array<[string, string]>;
});

describe('cm round robin', () => {
  const wins = new Map<string, number>();
  const played = new Map<string, number>();
  const results: AiMatchResult[] = [];

  beforeAll(() => {
    for (const ids of ORDERED_PAIRS) {
      for (const base of SEED_BASES)
        for (let match = 0; match < MATCHES_PER_BASE; match++) {
          const result = playAiMatch(ids, 'cm', base + match);
          results.push(result);
          for (const id of ids) played.set(id, (played.get(id) ?? 0) + 1);
          if (result.winner !== null) {
            const winnerId = ids[result.winner];
            wins.set(winnerId, (wins.get(winnerId) ?? 0) + 1);
          }
        }
    }
  }, SUITE_TIMEOUT_MS);

  it('plays the full schedule of 6 matches for each of the 182 ordered pairs', () => {
    expect(ORDERED_PAIRS).toHaveLength(182);
    expect(results).toHaveLength(ORDERED_PAIRS.length * MATCHES_PER_PAIR);
  });

  it('finishes every match', () => {
    expect(results.filter((result) => !result.finished)).toHaveLength(0);
  });

  it.each(ROSTER_IDS)('keeps the win rate of %s between 25 and 75 percent', (id) => {
    const rate = ((wins.get(id) ?? 0) * PERCENT) / (played.get(id) ?? 1);
    expect(rate).toBeGreaterThanOrEqual(MIN_WIN_PCT);
    expect(rate).toBeLessThanOrEqual(MAX_WIN_PCT);
  });

  it('keeps every party within noise of the median, above and below', () => {
    const rates = new Map<string, number[]>();
    for (const id of ROSTER_IDS) {
      const rate = ((wins.get(id) ?? 0) * PERCENT) / (played.get(id) ?? 1);
      const party = PARTY_OF[id] ?? id;
      rates.set(party, [...(rates.get(party) ?? []), rate]);
    }
    const partyMeans = [...rates.values()]
      .map((list) => list.reduce((sum, rate) => sum + rate, 0) / list.length)
      .sort((left, right) => left - right);
    const medianParty = partyMeans[Math.trunc(partyMeans.length / 2)] ?? 0;
    expect((partyMeans.at(-1) ?? 0) - medianParty).toBeLessThanOrEqual(PARTY_NOISE_PCT);
    expect(medianParty - (partyMeans[0] ?? 0)).toBeLessThanOrEqual(PARTY_NOISE_PCT);
  });
});

describe('round length', () => {
  it.each(['mla', 'cm'] as DifficultyId[])(
    'has a median %s round between 25 and 50 seconds of fighting',
    (difficulty) => {
      const lengths = RING_PAIRS.flatMap((ids) =>
        ROUND_SEEDS.flatMap((seed) => playAiMatch(ids, difficulty, seed).roundTicks),
      );
      const seconds = median(lengths) / TICKS_PER_SECOND;
      expect(seconds).toBeGreaterThanOrEqual(MIN_ROUND_SECONDS);
      expect(seconds).toBeLessThanOrEqual(MAX_ROUND_SECONDS);
    },
    SUITE_TIMEOUT_MS,
  );
});
