/**
 * Attack lifecycle and hit resolution. Starting, advancing and ending attacks mutate a fighter
 * in place; hit detection is pure and runs on the pre-resolution state so a tick's outcomes never
 * depend on player index.
 */

import { ARENA_WIDTH, FIGHTER_HALF_WIDTH, FIGHTER_HEIGHT } from './constants';
import { getMove } from './data/moves';
import type { FighterState, InputFrame, MatchState, MoveDef } from './types';

/** Lowest point of an attack hitbox above the attacker's feet, in world units. */
const HITBOX_BOTTOM = 60;
/** Highest point of an attack hitbox above the attacker's feet, in world units. */
const HITBOX_TOP = 160;
/** Divisor used to find the vertical middle of the hitbox. */
const MIDPOINT_DIVISOR = 2;
/** Knockback lost per tick, in world units per tick. */
const KNOCKBACK_DECAY = 1;
const MIN_X = FIGHTER_HALF_WIDTH;
const MAX_X = ARENA_WIDTH - FIGHTER_HALF_WIDTH;

/** One resolved hit, computed before any state changes are applied. */
export interface Hit {
  attacker: 0 | 1;
  defender: 0 | 1;
  move: MoveDef;
}

/** True when the fighter is free to walk, jump or start an attack. */
export function canAct(fighter: FighterState): boolean {
  return fighter.action === 'idle' || fighter.action === 'walk' || fighter.action === 'jump';
}

/** Counts down hitstun and blockstun and frees the fighter when the timer runs out. */
export function tickActionTimers(fighter: FighterState): void {
  if (fighter.action !== 'hitstun' && fighter.action !== 'blockstun') return;
  fighter.actionTicks -= 1;
  if (fighter.actionTicks <= 0) {
    fighter.actionTicks = 0;
    fighter.action = 'idle';
  }
}

/** Advances an attack by one tick and clears it, freeing the fighter, once recovery ends. */
export function advanceAttack(fighter: FighterState): void {
  const attack = fighter.attack;
  if (attack === null) return;
  attack.frame += 1;
  const move = getMove(attack.moveId);
  if (attack.frame >= move.startup + move.active + move.recovery) {
    fighter.attack = null;
    fighter.action = 'idle';
  }
}

/** Returns the move whose button was freshly pressed this tick, punch before kick. */
function pressedMove(fighter: FighterState, input: InputFrame): MoveDef | null {
  const previous = fighter.previousInput;
  if (input.punch && !previous.punch) return getMove('punch');
  if (input.kick && !previous.kick) return getMove('kick');
  return null;
}

/** Starts an attack on a rising-edge button press; ground and air attacks are both allowed. */
export function startAttack(fighter: FighterState, input: InputFrame): void {
  if (!canAct(fighter)) return;
  const move = pressedMove(fighter, input);
  if (move === null) return;
  fighter.attack = { moveId: move.id, frame: 0, hasHit: false, connected: false };
  fighter.action = 'attack';
  fighter.actionTicks = 0;
  fighter.velocityX = 0;
}

/** Applies knockback to x with wall clamping, then decays it by one toward zero. */
export function applyKnockback(fighter: FighterState): void {
  if (fighter.knockbackX === 0) return;
  const target = fighter.x + fighter.knockbackX;
  fighter.x = Math.min(MAX_X, Math.max(MIN_X, target));
  const hitWall = fighter.x !== target;
  const decayed = Math.max(0, Math.abs(fighter.knockbackX) - KNOCKBACK_DECAY);
  fighter.knockbackX = hitWall ? 0 : Math.sign(fighter.knockbackX) * decayed;
}

/** True when the attack is in its active frames and has not yet hit. */
function isLive(fighter: FighterState): boolean {
  const attack = fighter.attack;
  if (attack === null || attack.hasHit) return false;
  const move = getMove(attack.moveId);
  return attack.frame >= move.startup && attack.frame < move.startup + move.active;
}

/** True when the attacker's hitbox overlaps the defender's hurtbox. */
function overlaps(attacker: FighterState, defender: FighterState, move: MoveDef): boolean {
  const reachX = attacker.x + attacker.facing * move.reach;
  const hitMin = Math.min(attacker.x, reachX);
  const hitMax = Math.max(attacker.x, reachX);
  const horizontal =
    hitMin < defender.x + FIGHTER_HALF_WIDTH && hitMax > defender.x - FIGHTER_HALF_WIDTH;
  const vertical =
    attacker.y + HITBOX_BOTTOM < defender.y + FIGHTER_HEIGHT &&
    attacker.y + HITBOX_TOP > defender.y;
  return horizontal && vertical;
}

/** Finds every hit this tick from the current, not yet resolved, state. */
export function findHits(fighters: [FighterState, FighterState]): Hit[] {
  const hits: Hit[] = [];
  for (const attacker of [0, 1] as const) {
    const defender = attacker === 0 ? 1 : 0;
    const source = fighters[attacker];
    if (!isLive(source) || source.attack === null) continue;
    const move = getMove(source.attack.moveId);
    if (overlaps(source, fighters[defender], move)) hits.push({ attacker, defender, move });
  }
  return hits;
}

/** Applies one hit: damage floored at zero, hitstun, knockback, loss of the defender's attack. */
function applyHit(state: MatchState, hit: Hit): void {
  const defender = state.fighters[hit.defender];
  const attacker = state.fighters[hit.attacker];
  const { move } = hit;
  defender.health = Math.max(0, defender.health - move.damage);
  defender.action = 'hitstun';
  defender.actionTicks = move.hitstun;
  defender.attack = null;
  defender.knockbackX = attacker.facing * move.knockback;
  state.events.push({
    type: 'hit',
    attacker: hit.attacker,
    defender: hit.defender,
    moveId: move.id,
    damage: move.damage,
    x: defender.x,
    y: attacker.y + Math.trunc((HITBOX_BOTTOM + HITBOX_TOP) / MIDPOINT_DIVISOR),
    blocked: false,
  });
}

/** Resolves all hits of the tick; every hit is decided before any is applied. */
export function resolveHits(state: MatchState): void {
  const hits = findHits(state.fighters);
  for (const hit of hits) {
    const attack = state.fighters[hit.attacker].attack;
    if (attack !== null) {
      attack.hasHit = true;
      attack.connected = true;
    }
  }
  for (const hit of hits) applyHit(state, hit);
}
