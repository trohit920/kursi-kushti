/**
 * The 14-fighter roster registry. Each fighter's tuning, combos, passive copy and placeholder look
 * live in the two roster files; this module joins them and looks fighters up by id.
 */

import type { FighterDef } from '../types';
import { ROSTER_A } from './rosterA';
import { ROSTER_B } from './rosterB';

/** Every fighter definition by id, in roster order. */
export const FIGHTERS: Readonly<Record<string, FighterDef>> = Object.fromEntries(
  [...ROSTER_A, ...ROSTER_B].map((def) => [def.id, def]),
);

/** Raised when a fighter id has no definition. */
export class UnknownFighterError extends Error {
  constructor(fighterId: string) {
    super(`Unknown fighter: ${fighterId}`);
    this.name = 'UnknownFighterError';
  }
}

/** Looks up a fighter definition by id. */
export function getFighterDef(fighterId: string): FighterDef {
  const def = FIGHTERS[fighterId];
  if (def === undefined) throw new UnknownFighterError(fighterId);
  return def;
}
