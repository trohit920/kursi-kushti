/**
 * Floor movement choices for the AI: closing on the opponent along the line between the fighters,
 * drifting or circling sideways, and backing off without pinning itself against a wall. Everything is
 * integer arithmetic on positions; the only randomness is a side roll passed in by the caller.
 */

import { ARENA_DEPTH, ARENA_WIDTH } from '../constants';
import { type FighterState, type InputFrame, NO_INPUT } from '../types';

const HALF_DIVISOR = 2;

/** Offset in world units under which the AI treats an axis as lined up and stops pressing it. */
export const ALIGN_DEADBAND = 12;

/** Distance from a side wall (x) in world units inside which the AI stops backing toward it. */
export const X_WALL_MARGIN = 240;

/** Distance from a depth wall (z) in world units inside which the AI stops circling toward it. */
export const Z_WALL_MARGIN = 180;

/** Middle of the arena on x, in world units. */
const ARENA_MIDDLE_X = Math.trunc(ARENA_WIDTH / HALF_DIVISOR);

/** Middle of the arena on z, in world units. */
const ARENA_MIDDLE_Z = Math.trunc(ARENA_DEPTH / HALF_DIVISOR);

/** Side roll values at or above this mean the positive direction; the roll is 0..99. */
const SIDE_ROLL_SPLIT = 50;

/** Direction of travel on one axis: -1, 0 or 1. */
type Sign = -1 | 0 | 1;

/** Sign of a value, with a dead zone of ALIGN_DEADBAND around zero. */
function signOutsideDeadband(value: number): Sign {
  if (Math.abs(value) <= ALIGN_DEADBAND) return 0;
  return value > 0 ? 1 : -1;
}

/** Builds a walking input from signs on each floor axis (z grows toward the viewer, "down"). */
export function walkInput(signX: Sign, signZ: Sign): InputFrame {
  return { ...NO_INPUT, right: signX > 0, left: signX < 0, down: signZ > 0, up: signZ < 0 };
}

/** Walk that closes on the foe along the line between the fighters. */
export function approachInput(me: FighterState, foe: FighterState): InputFrame {
  return walkInput(signOutsideDeadband(foe.x - me.x), signOutsideDeadband(foe.z - me.z));
}

/** Direction toward the arena middle on one axis, from a position and the axis length. */
function towardMiddle(position: number, length: number): Sign {
  return position < Math.trunc(length / HALF_DIVISOR) ? 1 : -1;
}

/** Side to move on one axis: toward the middle when close to a wall, else by the roll. */
function sideOnAxis(position: number, length: number, margin: number, roll: number): Sign {
  const nearWall = position < margin || position > length - margin;
  if (nearWall) return towardMiddle(position, length);
  return roll >= SIDE_ROLL_SPLIT ? 1 : -1;
}

/** Sideways move around the foe: along the axis where the fighters are closest in line. */
export function strafeInput(me: FighterState, foe: FighterState, roll: number): InputFrame {
  const alongX = Math.abs(foe.x - me.x) >= Math.abs(foe.z - me.z);
  if (alongX) return walkInput(0, sideOnAxis(me.z, ARENA_DEPTH, Z_WALL_MARGIN, roll));
  return walkInput(sideOnAxis(me.x, ARENA_WIDTH, X_WALL_MARGIN, roll), 0);
}

/** Close on the foe and add sideways drift on an axis the approach is not already using. */
export function driftApproachInput(me: FighterState, foe: FighterState, roll: number): InputFrame {
  const approach = approachInput(me, foe);
  const drift = strafeInput(me, foe, roll);
  return {
    ...approach,
    left: approach.left || (!approach.right && drift.left),
    right: approach.right || (!approach.left && drift.right),
    up: approach.up || (!approach.down && drift.up),
    down: approach.down || (!approach.up && drift.down),
  };
}

/** True when backing away on x would run toward a nearby side wall. */
function backsIntoWall(me: FighterState, foe: FighterState): boolean {
  const awayRight = me.x > foe.x;
  return awayRight ? me.x > ARENA_WIDTH - X_WALL_MARGIN : me.x < X_WALL_MARGIN;
}

/** Back away from the foe; near a wall, slip sideways along it instead of pressing into it. */
export function retreatInput(me: FighterState, foe: FighterState, roll: number): InputFrame {
  if (backsIntoWall(me, foe)) return strafeInput(me, foe, roll);
  return walkInput(me.x >= foe.x ? 1 : -1, 0);
}

/** Distance in world units from a wall inside which a fighter counts as standing on it. */
export const WALL_BAND = 70;

/** True when the fighter stands within WALL_BAND of any wall of the arena. */
export function isAtWall(fighter: FighterState): boolean {
  return (
    fighter.x < WALL_BAND ||
    fighter.x > ARENA_WIDTH - WALL_BAND ||
    fighter.z < WALL_BAND ||
    fighter.z > ARENA_DEPTH - WALL_BAND
  );
}

/** Walk toward the middle of the arena, used to leave a wall the AI has stood on too long. */
export function centerInput(me: FighterState): InputFrame {
  return walkInput(
    signOutsideDeadband(ARENA_MIDDLE_X - me.x),
    signOutsideDeadband(ARENA_MIDDLE_Z - me.z),
  );
}
