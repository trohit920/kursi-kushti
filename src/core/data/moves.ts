/**
 * Static move definitions: the basic attacks and each fighter's guard-breaking finishers.
 * Durations are in ticks and distances in world units; specials and supers arrive in Task 9.
 */

import type { MoveDef } from '../types';

const PUNCH: MoveDef = {
  id: 'punch',
  kind: 'light',
  startup: 5,
  active: 3,
  recovery: 8,
  damage: 40,
  hitstun: 14,
  blockstun: 8,
  reach: 110,
  knockback: 6,
  guardBreak: false,
  zone: null,
};

const KICK: MoveDef = {
  id: 'kick',
  kind: 'finisher',
  startup: 8,
  active: 4,
  recovery: 12,
  damage: 60,
  hitstun: 18,
  blockstun: 10,
  reach: 130,
  knockback: 10,
  guardBreak: false,
  zone: null,
};

/** Builds a guard-breaking finisher; every finisher shares the same tuning. */
function finisher(id: string): MoveDef {
  return {
    id,
    kind: 'finisher',
    startup: 10,
    active: 4,
    recovery: 16,
    damage: 110,
    hitstun: 30,
    blockstun: 20,
    reach: 140,
    knockback: 18,
    guardBreak: true,
    zone: null,
  };
}

const FINISHER_IDS = [
  'bhashan_finisher_a',
  'bhashan_finisher_b',
  'dashboard_finisher_a',
  'dashboard_finisher_b',
] as const;

const MOVES: Readonly<Record<string, MoveDef>> = {
  punch: PUNCH,
  kick: KICK,
  ...Object.fromEntries(FINISHER_IDS.map((id) => [id, finisher(id)])),
};

/** Raised when a move id has no definition. */
export class UnknownMoveError extends Error {
  constructor(moveId: string) {
    super(`Unknown move: ${moveId}`);
    this.name = 'UnknownMoveError';
  }
}

/** Looks up a move definition by id. */
export function getMove(moveId: string): MoveDef {
  const move = MOVES[moveId];
  if (move === undefined) throw new UnknownMoveError(moveId);
  return move;
}
