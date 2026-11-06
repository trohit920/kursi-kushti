/**
 * Ground warning zones of specials and supers as pure helpers. A zone is an oriented floor box fixed
 * in world space when the move starts and checked against targets on the floor; it never follows the
 * attacker. It is not clipped for the hit test: only the part inside the arena can touch a fighter.
 */

import {
  ARENA_WIDTH,
  FIGHTER_HALF_WIDTH,
  SPECIAL_ZONE_HALF_DEPTH,
  SUPER_ZONE_HALF_DEPTH,
  ZONE_MAX_HIT_Y,
} from './constants';
import { boxHitsCircle, DIRECTION_SCALE, type FloorBox, truncDiv } from './geometry';
import type { FighterState, MatchState, MoveDef, Telegraph } from './types';

/** Returns the box's extent on x, clipped to the arena, for the side-view render and the AI. */
function boxSpanX(box: FloorBox): { x0: number; x1: number } {
  const nearX = box.originX + truncDiv(box.dirX * box.near, DIRECTION_SCALE);
  const farX = box.originX + truncDiv(box.dirX * box.far, DIRECTION_SCALE);
  const spread = truncDiv(Math.abs(box.dirZ) * box.halfDepth, DIRECTION_SCALE);
  return {
    x0: Math.max(0, Math.min(nearX, farX) - spread),
    x1: Math.min(ARENA_WIDTH, Math.max(nearX, farX) + spread),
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
    ...boxSpanX(box),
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
