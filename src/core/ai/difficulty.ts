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
  },
  mla: {
    decisionIntervalTicks: 18,
    attackPct: 55,
    blockPct: 30,
    dodgePct: 25,
    comboPct: 25,
    meterPct: 50,
    strafePct: 10,
  },
  cm: {
    decisionIntervalTicks: 10,
    attackPct: 70,
    blockPct: 50,
    dodgePct: 55,
    comboPct: 60,
    meterPct: 80,
    strafePct: 22,
  },
  pm: {
    decisionIntervalTicks: 5,
    attackPct: 85,
    blockPct: 70,
    dodgePct: 80,
    comboPct: 90,
    meterPct: 100,
    strafePct: 35,
  },
};
