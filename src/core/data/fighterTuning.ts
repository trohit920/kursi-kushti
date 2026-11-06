/**
 * Tuning blocks that fighters share by passive engine. A fighter spreads one of these into its
 * definition and overrides only what makes it different, so the engine values live in one place.
 */

import {
  DEFAULT_SPECIAL_RECHARGE,
  HOSTEL_HEALTH_PCT,
  HOSTEL_SPECIAL_RECHARGE,
  HOSTEL_WALK_SPEED,
  MAX_HEALTH,
  PERCENT_SCALE,
  PERFECT_BLOCK_WINDOW_TICKS,
  PERFECT_SUPER_BONUS,
  RETAKE_SUPER_BONUS,
  RETAKE_WINDOW_TICKS,
  THICK_SKIN_WALK_SPEED,
  WALK_SPEED,
} from '../constants';
import type { FighterDef } from '../types';

/** The numeric tuning every fighter carries. */
export type FighterTuning = Pick<
  FighterDef,
  'maxHealth' | 'walkSpeed' | 'specialRecharge' | 'perfectWindowTicks' | 'perfectSuperBonus'
>;

/** Tuning every fighter starts from; an engine block overrides only what makes it different. */
export const DEFAULT_TUNING: FighterTuning = {
  maxHealth: MAX_HEALTH,
  walkSpeed: WALK_SPEED,
  specialRecharge: DEFAULT_SPECIAL_RECHARGE,
  perfectWindowTicks: PERFECT_BLOCK_WINDOW_TICKS,
  perfectSuperBonus: PERFECT_SUPER_BONUS,
};

/** Thick Skin fighters walk slowly; the damage cut itself lives in the passive engine. */
export const THICK_SKIN_TUNING: FighterTuning = {
  ...DEFAULT_TUNING,
  walkSpeed: THICK_SKIN_WALK_SPEED,
};

/** Hostel Hustle fighters are quick with a fast special meter, but have less health. */
export const HOSTEL_TUNING: FighterTuning = {
  ...DEFAULT_TUNING,
  maxHealth: Math.trunc((MAX_HEALTH * HOSTEL_HEALTH_PCT) / PERCENT_SCALE),
  walkSpeed: HOSTEL_WALK_SPEED,
  specialRecharge: HOSTEL_SPECIAL_RECHARGE,
};

/** Retake fighters have a wider perfect-block window and a bigger reward for it. */
export const RETAKE_TUNING: FighterTuning = {
  ...DEFAULT_TUNING,
  perfectWindowTicks: RETAKE_WINDOW_TICKS,
  perfectSuperBonus: RETAKE_SUPER_BONUS,
};
