/**
 * Pure movement helpers that mutate a fighter or fighter pair in place: walking on both floor axes,
 * jumping, walls, lock-on, knockback and keeping fighters apart.
 * The caller passes copies, so the match input state is never touched.
 */

import {
  ARENA_DEPTH,
  ARENA_WIDTH,
  DIAGONAL_WALK_PERMILLE,
  FIGHTER_HALF_WIDTH,
  GRAVITY,
  JUMP_VELOCITY,
} from './constants';
import { DIRECTION_SCALE, DIRECTION_SCALE_SQUARED, direction, isqrt, truncDiv } from './geometry';
import { walkSpeedOf } from './passives';
import type { FighterState, InputFrame } from './types';

const MIN_X = FIGHTER_HALF_WIDTH;
const MAX_X = ARENA_WIDTH - FIGHTER_HALF_WIDTH;
const MIN_Z = FIGHTER_HALF_WIDTH;
const MAX_Z = ARENA_DEPTH - FIGHTER_HALF_WIDTH;
const MIN_SEPARATION = 2 * FIGHTER_HALF_WIDTH;
const HALF_DIVISOR = 2;
const PERMILLE = 1000;

/** A floor position another fighter can be aimed at. */
export interface FloorPoint {
  x: number;
  z: number;
}

/** Clamps a value to a closed range. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/**
 * Sets velocity on both floor axes from the four-way input; opposite directions cancel. Down raises
 * z and up lowers it. A diagonal moves each axis at 707 per thousand of the speed, truncated, so it is never faster than straight.
 */
export function applyWalkInput(fighter: FighterState, input: InputFrame, walkSpeed: number): void {
  const stepX = Number(input.right) - Number(input.left);
  const stepZ = Number(input.down) - Number(input.up);
  const speed = walkSpeedOf(fighter, walkSpeed);
  const axisSpeed =
    stepX !== 0 && stepZ !== 0 ? truncDiv(speed * DIAGONAL_WALK_PERMILLE, PERMILLE) : speed;
  fighter.velocityX = stepX * axisSpeed + 0;
  fighter.velocityZ = stepZ * axisSpeed + 0;
}

/** Starts a jump on a fresh jump press while grounded. */
export function applyJumpInput(fighter: FighterState, input: InputFrame): void {
  const freshPress = input.jump && !fighter.previousInput.jump;
  if (freshPress && fighter.grounded) {
    fighter.velocityY = JUMP_VELOCITY;
    fighter.grounded = false;
  }
}

/** Integrates position, applies gravity, lands at y 0 and clamps x and z to the arena. */
export function integrate(fighter: FighterState): void {
  fighter.x = clamp(fighter.x + fighter.velocityX, MIN_X, MAX_X);
  fighter.z = clamp(fighter.z + fighter.velocityZ, MIN_Z, MAX_Z);
  if (fighter.grounded) return;
  fighter.y += fighter.velocityY;
  fighter.velocityY -= GRAVITY;
  if (fighter.y <= 0) {
    fighter.y = 0;
    fighter.velocityY = 0;
    fighter.grounded = true;
  }
}

/** Stops walking on both floor axes. */
export function stopWalking(fighter: FighterState): void {
  fighter.velocityX = 0;
  fighter.velocityZ = 0;
}

/** Sets idle, walk or jump from the current movement, leaving attack, stun and later actions. */
export function updateMovementAction(fighter: FighterState): void {
  const isMovementAction =
    fighter.action === 'idle' || fighter.action === 'walk' || fighter.action === 'jump';
  if (!isMovementAction) return;
  if (!fighter.grounded) fighter.action = 'jump';
  else fighter.action = fighter.velocityX === 0 && fighter.velocityZ === 0 ? 'idle' : 'walk';
}

/**
 * Turns a fighter toward a point. Coinciding positions keep the direction it had. The side-view
 * `facing` follows the x part of the direction and also stays put when that part is zero.
 */
export function aimAt(fighter: FighterState, target: FloorPoint): void {
  const aim = direction(fighter.x, fighter.z, target.x, target.z);
  if (aim === null) return;
  fighter.facingX = aim.x;
  fighter.facingZ = aim.z;
  if (aim.x !== 0) fighter.facing = aim.x > 0 ? 1 : -1;
}

/** True when lock-on holds: during an attack, in any stun and on the floor, a fighter keeps its direction. */
function holdsDirection(fighter: FighterState): boolean {
  return (
    fighter.attack !== null ||
    fighter.action === 'hitstun' ||
    fighter.action === 'blockstun' ||
    fighter.action === 'guardBroken' ||
    fighter.action === 'ko'
  );
}

/** Lock-on: turns each fighter that is free to turn toward the other. */
export function updateLockOn(fighters: [FighterState, FighterState]): void {
  const [first, second] = fighters;
  if (!holdsDirection(first)) aimAt(first, second);
  if (!holdsDirection(second)) aimAt(second, first);
}

/** The sum 1 + 2 + ... + speed: how far knockback at this speed still has to travel. */
function travelLeft(speed: number): number {
  return truncDiv(speed * (speed + 1), HALF_DIVISOR);
}

/**
 * Displacement on one axis this tick. Taking the difference of the truncated remaining travel carries
 * rounding from tick to tick, so the axis ends within a unit of its true share of the whole distance.
 */
function knockbackStep(axisDirection: number, speed: number): number {
  if (speed <= 0) return 0;
  const before = truncDiv(axisDirection * travelLeft(speed), DIRECTION_SCALE);
  const after = truncDiv(axisDirection * travelLeft(speed - 1), DIRECTION_SCALE);
  return before - after;
}

/** Sets the per-axis displacement of the coming tick from the speed and direction. */
function syncKnockback(fighter: FighterState): void {
  fighter.knockbackX = knockbackStep(fighter.knockbackDirX, fighter.knockbackSpeed);
  fighter.knockbackZ = knockbackStep(fighter.knockbackDirZ, fighter.knockbackSpeed);
}

/** Starts knockback along a direction at a speed in world units per tick, replacing any before it. */
export function launchKnockback(
  fighter: FighterState,
  dirX: number,
  dirZ: number,
  speed: number,
): void {
  fighter.knockbackSpeed = speed;
  fighter.knockbackDirX = dirX;
  fighter.knockbackDirZ = dirZ;
  syncKnockback(fighter);
}

/**
 * Moves a fighter by its knockback and slows it by one along the line. A wall stops that axis while
 * the other carries on; with no axis left, or no speed, the knockback is over.
 */
export function applyKnockback(fighter: FighterState): void {
  if (fighter.knockbackSpeed === 0) return;
  const targetX = fighter.x + fighter.knockbackX;
  const targetZ = fighter.z + fighter.knockbackZ;
  fighter.x = clamp(targetX, MIN_X, MAX_X);
  fighter.z = clamp(targetZ, MIN_Z, MAX_Z);
  if (fighter.x !== targetX) fighter.knockbackDirX = 0;
  if (fighter.z !== targetZ) fighter.knockbackDirZ = 0;
  const blocked = fighter.knockbackDirX === 0 && fighter.knockbackDirZ === 0;
  fighter.knockbackSpeed = blocked ? 0 : fighter.knockbackSpeed - 1;
  syncKnockback(fighter);
}

/** How far a position must shift to be back inside a range; 0 when it already is. */
function shiftIntoRange(value: number, low: number, high: number): number {
  return Math.max(low - value, 0) - Math.max(value - high, 0);
}

/**
 * Keeps a just-separated pair inside the walls. Whichever fighter crossed a wall comes back, and the
 * other shifts by the same amount, so the distance between them is kept: no overlap, no tunnelling.
 */
function shiftPairInsideWalls(first: FighterState, second: FighterState): void {
  const shiftX = shiftIntoRange(first.x, MIN_X, MAX_X) || shiftIntoRange(second.x, MIN_X, MAX_X);
  const shiftZ = shiftIntoRange(first.z, MIN_Z, MAX_Z) || shiftIntoRange(second.z, MIN_Z, MAX_Z);
  first.x += shiftX;
  second.x += shiftX;
  first.z += shiftZ;
  second.z += shiftZ;
}

/**
 * Splits an overlap on a shared z line, exactly as the side-view game did: the fighter with the lower
 * x (the first fighter on an exact tie) takes the truncated half, so exact overlap falls back to x.
 */
function separateOnSameDepth(first: FighterState, second: FighterState): void {
  const overlap = MIN_SEPARATION - Math.abs(first.x - second.x);
  if (overlap <= 0) return;
  const [left, right] = first.x <= second.x ? [first, second] : [second, first];
  const leftShare = Math.trunc(overlap / HALF_DIVISOR);
  left.x -= leftShare;
  right.x += overlap - leftShare;
  shiftPairInsideWalls(first, second);
}

/** Rounds a positive division up. */
function ceilDiv(dividend: number, divisor: number): number {
  return truncDiv(dividend + divisor - 1, divisor);
}

/** Which fighter a wall holds on one axis after a push, or null when neither crossed it. */
function pinnedAxis(first: number, second: number, low: number, high: number): 0 | 1 | null {
  if (shiftIntoRange(first, low, high) !== 0) return 0;
  return shiftIntoRange(second, low, high) !== 0 ? 1 : null;
}

/**
 * Rounding each half of a push up can clear an overlap by one unit too many. When a wall holds one
 * fighter, the free fighter gives that unit back, so a walker pressing a pinned fighter settles at
 * exactly the touching distance instead of alternating between two spacings. `signedOvershoot` is
 * the overshoot with the sign of the second fighter's offset from the first.
 */
function trimOvershoot(
  first: FighterState,
  second: FighterState,
  axis: 'x' | 'z',
  pinned: 0 | 1,
  signedOvershoot: number,
): void {
  if (pinned === 0) second[axis] -= signedOvershoot;
  else first[axis] += signedOvershoot;
}

/**
 * Pushes overlapping circles at different depths apart along the line between them. Each axis push
 * rounds up and each fighter takes half rounded up, so one step always clears the overlap and the
 * result mirrors exactly through the arena centre.
 */
function separateCircles(first: FighterState, second: FighterState): void {
  const offsetX = second.x - first.x;
  const offsetZ = second.z - first.z;
  const distanceSquared = offsetX * offsetX + offsetZ * offsetZ;
  if (distanceSquared >= MIN_SEPARATION * MIN_SEPARATION) return;
  const scaledDistance = isqrt(distanceSquared * DIRECTION_SCALE_SQUARED);
  const scaledOverlap = MIN_SEPARATION * DIRECTION_SCALE - scaledDistance;
  const pushX = ceilDiv(Math.abs(offsetX) * scaledOverlap, scaledDistance);
  const pushZ = ceilDiv(Math.abs(offsetZ) * scaledOverlap, scaledDistance);
  const eachX = Math.sign(offsetX) * ceilDiv(pushX, HALF_DIVISOR);
  const eachZ = Math.sign(offsetZ) * ceilDiv(pushZ, HALF_DIVISOR);
  first.x -= eachX;
  second.x += eachX;
  first.z -= eachZ;
  second.z += eachZ;
  const overshootX = 2 * Math.abs(eachX) - pushX;
  const overshootZ = 2 * Math.abs(eachZ) - pushZ;
  const pinnedX = pinnedAxis(first.x, second.x, MIN_X, MAX_X);
  const pinnedZ = pinnedAxis(first.z, second.z, MIN_Z, MAX_Z);
  shiftPairInsideWalls(first, second);
  if (pinnedX !== null) trimOvershoot(first, second, 'x', pinnedX, Math.sign(offsetX) * overshootX);
  if (pinnedZ !== null) trimOvershoot(first, second, 'z', pinnedZ, Math.sign(offsetZ) * overshootZ);
}

/** Keeps grounded fighters from overlapping; a wall-pinned fighter shifts the other instead. */
export function separateFighters(fighters: [FighterState, FighterState]): void {
  const [first, second] = fighters;
  if (!first.grounded || !second.grounded) return;
  if (first.z === second.z) separateOnSameDepth(first, second);
  else separateCircles(first, second);
}
