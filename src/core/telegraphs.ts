/**
 * Ground warning zones of specials and supers as pure helpers. A zone is an oriented floor box fixed
 * in world space when the move starts and checked against targets on the floor; it never follows the
 * attacker. It is not clipped for the hit test: only the part inside the arena can touch a fighter.
 */

import {
  FIGHTER_HALF_WIDTH,
  SPECIAL_ZONE_HALF_DEPTH,
  SUPER_ZONE_HALF_DEPTH,
  ZONE_MAX_HIT_Y,
} from './constants';
import { boxHitsCircle, type FloorBox } from './geometry';
import type { FighterState, MatchState, MoveDef, Telegraph } from './types';

/** Builds the telegraph for a move the owner starts on the given match tick, or null without a zone. */
export function createTelegraph(
  owner: 0 | 1,
  attacker: FighterState,
  move: MoveDef,
  tick: number,
): Telegraph | null {
  if (move.zone === null) return null;
  const box: FloorBox = {
    originX: attacker.x,
    originZ: attacker.z,
    dirX: attacker.facingX,
    dirZ: attacker.facingZ,
    near: move.zone.offset,
    far: move.zone.offset + move.zone.width,
    halfDepth: move.kind === 'super' ? SUPER_ZONE_HALF_DEPTH : SPECIAL_ZONE_HALF_DEPTH,
  };
  const activeTick = tick + move.startup;
  return {
    owner,
    moveId: move.id,
    ...box,
    activeTick,
    endTick: activeTick + move.active,
  };
}

/** True when the target's hurtbox overlaps the zone and its feet are below the height limit. */
export function zoneContains(telegraph: Telegraph, target: FighterState): boolean {
  return (
    target.y < ZONE_MAX_HIT_Y && boxHitsCircle(telegraph, target.x, target.z, FIGHTER_HALF_WIDTH)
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
