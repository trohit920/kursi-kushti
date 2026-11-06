/**
 * Special and super meter rules as pure functions. Special refills each fight tick at the
 * fighter's own rate; super fills from damage dealt and half of damage taken. Both clamp at their maximum.
 */

import { SPECIAL_MAX, SUPER_GAIN_DIVISOR_TAKEN, SUPER_MAX } from './constants';
import { getFighterDef } from './data/fighters';
import type { FighterState } from './types';

/** Returns the special meter after one tick of recharge. */
export function rechargedSpecial(fighter: FighterState): number {
  const { specialRecharge } = getFighterDef(fighter.id);
  return Math.min(SPECIAL_MAX, fighter.special + specialRecharge);
}

/** Returns the super meter after dealing and taking the given damage, clamped to the maximum. */
export function gainSuper(fighter: FighterState, dealt: number, taken: number): number {
  const gained = dealt + Math.trunc(taken / SUPER_GAIN_DIVISOR_TAKEN);
  return Math.min(SUPER_MAX, fighter.super + gained);
}
