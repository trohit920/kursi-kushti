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
  /** Ticks between deciding to attack, spend meter or guard and pressing the button; 0 is instant. */
  reactionTicks: number;
  /** Extra ticks of rest after an attack, meter or guard decision before the next decision. */
  pauseTicks: number;
}

/** Parameters for every difficulty tier. */
export const DIFFICULTIES: Record<DifficultyId, DifficultyParams> = {
  panchayat: {
    decisionIntervalTicks: 36,
    attackPct: 25,
    blockPct: 5,
    dodgePct: 3,
    comboPct: 0,
    meterPct: 10,
    strafePct: 2,
    mashIntervalTicks: 20,
    safeHeedPct: 30,
    itemGreedPct: 25,
    reactionTicks: 24,
    pauseTicks: 40,
  },
  mla: {
    decisionIntervalTicks: 18,
    attackPct: 48,
    blockPct: 20,
    dodgePct: 15,
    comboPct: 28,
    meterPct: 40,
    strafePct: 6,
    mashIntervalTicks: 14,
    safeHeedPct: 55,
    itemGreedPct: 50,
    reactionTicks: 10,
    pauseTicks: 0,
  },
  cm: {
    decisionIntervalTicks: 14,
    attackPct: 67,
    blockPct: 22,
    dodgePct: 55,
    comboPct: 30,
    meterPct: 72,
    strafePct: 12,
    mashIntervalTicks: 10,
    safeHeedPct: 80,
    itemGreedPct: 75,
    reactionTicks: 9,
    pauseTicks: 0,
  },
  pm: {
    decisionIntervalTicks: 12,
    attackPct: 68,
    blockPct: 40,
    dodgePct: 88,
    comboPct: 50,
    meterPct: 85,
    strafePct: 28,
    mashIntervalTicks: 7,
    safeHeedPct: 100,
    itemGreedPct: 95,
    reactionTicks: 9,
    pauseTicks: 0,
  },
};
