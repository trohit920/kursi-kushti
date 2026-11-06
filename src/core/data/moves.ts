/**
 * Static move definitions for the basic attacks. Durations are in ticks and distances in world
 * units; zones stay null until Task 9 adds specials and supers.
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

const MOVES: Readonly<Record<string, MoveDef>> = { punch: PUNCH, kick: KICK };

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
