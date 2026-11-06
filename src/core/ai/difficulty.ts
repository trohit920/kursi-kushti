/**
 * Difficulty presets for the rule-based AI. Each value is a percentage (0..100) except the
 * decision interval, which is in ticks.
 */

/** Names of the four difficulty tiers. */
export type DifficultyId = 'panchayat' | 'mla' | 'cm' | 'pm';

/** The tiers from easiest to hardest. */
export const DIFFICULTY_LADDER: readonly DifficultyId[] = ['panchayat', 'mla', 'cm', 'pm'];

/** Tunable behaviour of the AI; later tasks use the guard, combo and meter fields. */
export interface DifficultyParams {
  decisionIntervalTicks: number;
  attackPct: number;
  blockPct: number;
  dodgePct: number;
  comboPct: number;
  meterPct: number;
  /** Chance per decision to drift or circle sideways instead of walking straight, 0..100. */
  strafePct: number;
  /** Ticks between presses while mashing up from a count; at least 2, so each is a fresh press. */
  mashIntervalTicks: number;
  /** Chance per decision to walk to the coming floor ahead of a shrink, 0..100. */
  safeHeedPct: number;
  /** Chance per decision to go for an item instead of the foe, 0..100. */
  itemGreedPct: number;
}

/** Parameters for every difficulty tier. */
export const DIFFICULTIES: Record<DifficultyId, DifficultyParams> = {
  panchayat: {
    decisionIntervalTicks: 30,
    attackPct: 35,
    blockPct: 10,
    dodgePct: 5,
    comboPct: 0,
    meterPct: 20,
    strafePct: 3,
    mashIntervalTicks: 20,
    safeHeedPct: 30,
    itemGreedPct: 25,
  },
  mla: {
    decisionIntervalTicks: 18,
    attackPct: 55,
    blockPct: 30,
    dodgePct: 25,
    comboPct: 25,
    meterPct: 50,
    strafePct: 10,
    mashIntervalTicks: 14,
    safeHeedPct: 55,
    itemGreedPct: 50,
  },
  cm: {
    decisionIntervalTicks: 10,
    attackPct: 70,
    blockPct: 50,
    dodgePct: 55,
    comboPct: 60,
    meterPct: 80,
    strafePct: 22,
    mashIntervalTicks: 10,
    safeHeedPct: 80,
    itemGreedPct: 75,
  },
  pm: {
    decisionIntervalTicks: 5,
    attackPct: 85,
    blockPct: 70,
    dodgePct: 80,
    comboPct: 90,
    meterPct: 100,
    strafePct: 35,
    mashIntervalTicks: 7,
    safeHeedPct: 100,
    itemGreedPct: 95,
  },
};
