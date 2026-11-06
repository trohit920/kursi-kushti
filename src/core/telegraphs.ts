/**
 * Ground warning zones of specials and supers as pure helpers. A zone is fixed in world space when
 * the move starts and is checked against targets on the floor; it never follows the attacker.
 */

import { ARENA_WIDTH, FIGHTER_HALF_WIDTH, ZONE_MAX_HIT_Y } from './constants';
import type { FighterState, MatchState, MoveDef, Telegraph, ZoneDef } from './types';

/** Returns the horizontal span of a zone for an attacker at x facing a direction, clipped to the arena. */
export function zoneSpan(x: number, facing: 1 | -1, zone: ZoneDef): { x0: number; x1: number } {
  const near = facing === 1 ? x + zone.offset : x - zone.offset;
  const far = facing === 1 ? near + zone.width : near - zone.width;
  return {
    x0: Math.max(0, Math.min(near, far)),
    x1: Math.min(ARENA_WIDTH, Math.max(near, far)),
  };
}

/** Builds the telegraph for a move the owner starts on the given match tick, or null without a zone. */
export function createTelegraph(
  owner: 0 | 1,
  attacker: FighterState,
  move: MoveDef,
  tick: number,
): Telegraph | null {
  if (move.zone === null) return null;
  const { x0, x1 } = zoneSpan(attacker.x, attacker.facing, move.zone);
  const activeTick = tick + move.startup;
  return { owner, moveId: move.id, x0, x1, activeTick, endTick: activeTick + move.active };
}

/** True when the target's hurtbox overlaps the zone and its feet are below the height limit. */
export function zoneContains(telegraph: Telegraph, target: FighterState): boolean {
  return (
    target.x + FIGHTER_HALF_WIDTH > telegraph.x0 &&
    target.x - FIGHTER_HALF_WIDTH < telegraph.x1 &&
    target.y < ZONE_MAX_HIT_Y
  );
}

/** Finds the telegraph an owner's move is currently warning with, if any. */
export function findTelegraph(
  telegraphs: readonly Telegraph[],
  owner: 0 | 1,
  moveId: string,
): Telegraph | undefined {
  return telegraphs.find((entry) => entry.owner === owner && entry.moveId === moveId);
}

/** Drops warnings whose active frames are over or whose owner is no longer performing the move. */
export function pruneTelegraphs(state: MatchState): void {
  state.telegraphs = state.telegraphs.filter((entry) => {
    const attack = state.fighters[entry.owner].attack;
    return state.tick < entry.endTick && attack !== null && attack.moveId === entry.moveId;
  });
}
