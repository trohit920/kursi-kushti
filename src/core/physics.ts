/**
 * Pure movement helpers that mutate a fighter or fighter pair in place.
 * The caller passes copies, so the match input state is never touched.
 */

import { ARENA_WIDTH, FIGHTER_HALF_WIDTH, GRAVITY, JUMP_VELOCITY } from './constants';
import { walkSpeedOf } from './passives';
import type { FighterState, InputFrame } from './types';

const MIN_X = FIGHTER_HALF_WIDTH;
const MAX_X = ARENA_WIDTH - FIGHTER_HALF_WIDTH;
const MIN_SEPARATION = 2 * FIGHTER_HALF_WIDTH;
const HALF_DIVISOR = 2;

/** Sets horizontal velocity from left/right input; opposite directions cancel. */
export function applyWalkInput(fighter: FighterState, input: InputFrame, walkSpeed: number): void {
  fighter.velocityX = (Number(input.right) - Number(input.left)) * walkSpeedOf(fighter, walkSpeed);
}

/** Starts a jump on a fresh jump press while grounded. */
export function applyJumpInput(fighter: FighterState, input: InputFrame): void {
  const freshPress = input.jump && !fighter.previousInput.jump;
  if (freshPress && fighter.grounded) {
    fighter.velocityY = JUMP_VELOCITY;
    fighter.grounded = false;
  }
}

/** Integrates position, applies gravity, lands at y 0 and clamps x to the arena. */
export function integrate(fighter: FighterState): void {
  fighter.x = Math.min(MAX_X, Math.max(MIN_X, fighter.x + fighter.velocityX));
  if (fighter.grounded) return;
  fighter.y += fighter.velocityY;
  fighter.velocityY -= GRAVITY;
  if (fighter.y <= 0) {
    fighter.y = 0;
    fighter.velocityY = 0;
    fighter.grounded = true;
  }
}

/** Sets idle, walk or jump from the current movement, leaving attack, stun and later actions. */
export function updateMovementAction(fighter: FighterState): void {
  const isMovementAction =
    fighter.action === 'idle' || fighter.action === 'walk' || fighter.action === 'jump';
  if (!isMovementAction) return;
  if (!fighter.grounded) fighter.action = 'jump';
  else fighter.action = fighter.velocityX === 0 ? 'idle' : 'walk';
}

/** Makes each fighter face the other; a tie keeps the current facing. */
export function updateFacing(fighters: [FighterState, FighterState]): void {
  const [first, second] = fighters;
  if (first.x === second.x) return;
  first.facing = first.x < second.x ? 1 : -1;
  second.facing = first.x < second.x ? -1 : 1;
}

/** Pushes overlapping grounded fighters apart; a wall-pinned fighter shifts the other instead. */
export function separateFighters(fighters: [FighterState, FighterState]): void {
  const [first, second] = fighters;
  if (!first.grounded || !second.grounded) return;
  const overlap = MIN_SEPARATION - Math.abs(first.x - second.x);
  if (overlap <= 0) return;
  const [left, right] = first.x <= second.x ? [first, second] : [second, first];
  const leftShare = Math.trunc(overlap / HALF_DIVISOR);
  left.x -= leftShare;
  right.x += overlap - leftShare;
  if (left.x < MIN_X) {
    right.x += MIN_X - left.x;
    left.x = MIN_X;
  } else if (right.x > MAX_X) {
    left.x -= right.x - MAX_X;
    right.x = MAX_X;
  }
}
