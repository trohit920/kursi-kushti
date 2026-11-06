/**
 * Attack lifecycle and hit resolution. Starting, advancing and ending attacks mutate a fighter
 * in place; hit detection is pure and runs on the pre-resolution state so a tick's outcomes never
 * depend on player index.
 */

import { clearChain, openChainWindow, resolveChainMove } from './combos';
import {
  ARENA_WIDTH,
  CHAIN_LENGTH,
  CHAIN_LUNGE_KNOCKBACK,
  FIGHTER_HALF_WIDTH,
  FIGHTER_HEIGHT,
  HITBOX_BOTTOM,
  HITBOX_TOP,
  MIDPOINT_DIVISOR,
} from './constants';
import { getFighterDef } from './data/fighters';
import { getMove } from './data/moves';
import {
  applyBlock,
  applyGuardBreak,
  applyPerfectBlock,
  type DefenseOutcome,
  resolveDefense,
} from './guard';
import { gainSuper } from './meters';
import type { AttackButton, FighterState, Hit, InputFrame, MatchState, MoveDef } from './types';

/** Knockback lost per tick, in world units per tick. */
const KNOCKBACK_DECAY = 1;
const MIN_X = FIGHTER_HALF_WIDTH;
const MAX_X = ARENA_WIDTH - FIGHTER_HALF_WIDTH;

/** True when the fighter is free to walk, jump or start an attack. */
export function canAct(fighter: FighterState): boolean {
  return fighter.action === 'idle' || fighter.action === 'walk' || fighter.action === 'jump';
}

/** Counts down hitstun, blockstun and guard break and frees the fighter when the timer runs out. */
export function tickActionTimers(fighter: FighterState): void {
  const timed =
    fighter.action === 'hitstun' ||
    fighter.action === 'blockstun' ||
    fighter.action === 'guardBroken';
  if (!timed) return;
  fighter.actionTicks -= 1;
  if (fighter.actionTicks <= 0) {
    fighter.actionTicks = 0;
    fighter.action = 'idle';
  }
}

/**
 * Advances an attack by one tick and clears it, freeing the fighter, once recovery ends. A whiffed
 * attack or a finished chain drops the chain; a connected one leaves it open for the next hit.
 */
export function advanceAttack(fighter: FighterState): void {
  const attack = fighter.attack;
  if (attack === null) return;
  attack.frame += 1;
  const move = getMove(attack.moveId);
  if (attack.frame < move.startup + move.active + move.recovery) return;
  fighter.attack = null;
  fighter.action = 'idle';
  fighter.bufferedButton = null;
  if (!attack.connected || fighter.chain.length >= CHAIN_LENGTH) clearChain(fighter);
}

/** Returns the button freshly pressed this tick, punch before kick. */
function pressedButton(fighter: FighterState, input: InputFrame): AttackButton | null {
  const previous = fighter.previousInput;
  if (input.punch && !previous.punch) return 'punch';
  if (input.kick && !previous.kick) return 'kick';
  return null;
}

/** Starts the attack a button becomes given the current chain, and adds it to the chain. */
function beginAttack(fighter: FighterState, button: AttackButton): void {
  const moveId = resolveChainMove(getFighterDef(fighter.id), fighter.chain, button);
  if (fighter.chain.length > 0) fighter.knockbackX = fighter.facing * CHAIN_LUNGE_KNOCKBACK;
  fighter.chain = [...fighter.chain, button];
  fighter.bufferedButton = null;
  fighter.attack = { moveId, frame: 0, hasHit: false, connected: false };
  fighter.action = 'attack';
  fighter.actionTicks = 0;
  fighter.velocityX = 0;
}

/** Starts an attack on a rising-edge button press; ground and air attacks are both allowed. */
export function startAttack(fighter: FighterState, input: InputFrame): void {
  if (!canAct(fighter)) return;
  const button = pressedButton(fighter, input);
  if (button !== null) beginAttack(fighter, button);
}

/**
 * Buffers a press made while a connected attack is active or recovering, and starts it on the
 * first recovery frame (or at once if already recovering). Whiffs and finishers never cancel.
 */
export function chainCancel(fighter: FighterState, input: InputFrame): void {
  const attack = fighter.attack;
  if (attack === null || !attack.connected || fighter.chain.length >= CHAIN_LENGTH) return;
  const move = getMove(attack.moveId);
  if (attack.frame < move.startup) return;
  fighter.bufferedButton = pressedButton(fighter, input) ?? fighter.bufferedButton;
  if (fighter.bufferedButton !== null && attack.frame >= move.startup + move.active) {
    beginAttack(fighter, fighter.bufferedButton);
  }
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

/**
 * Applies one hit by how the defender received it. A plain hit or a guard break deals full damage,
 * hitstun and knockback and drops the defender's attack; a guard break then swaps the stun for
 * the guard-broken state.
 */
function applyHit(state: MatchState, hit: Hit, outcome: DefenseOutcome): void {
  if (outcome === 'block') {
    applyBlock(state, hit);
    return;
  }
  if (outcome === 'perfect') {
    applyPerfectBlock(state, hit);
    return;
  }
  const defender = state.fighters[hit.defender];
  const attacker = state.fighters[hit.attacker];
  const { move } = hit;
  const dealt = Math.min(defender.health, move.damage);
  defender.health -= dealt;
  attacker.super = gainSuper(attacker, dealt, 0);
  defender.super = gainSuper(defender, 0, dealt);
  attacker.comboHits += 1;
  defender.action = 'hitstun';
  defender.actionTicks = move.hitstun;
  defender.attack = null;
  clearChain(defender);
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
  if (outcome === 'guardBreak') applyGuardBreak(state, hit);
}

/** Resolves all hits of the tick; every hit and its defense outcome is decided before any is applied. */
export function resolveHits(state: MatchState): void {
  const hits = findHits(state.fighters);
  const outcomes = hits.map((hit) =>
    resolveDefense(
      hit.move,
      state.fighters[hit.defender],
      getFighterDef(state.fighters[hit.defender].id),
    ),
  );
  for (const hit of hits) {
    const attack = state.fighters[hit.attacker].attack;
    if (attack !== null) {
      attack.hasHit = true;
      attack.connected = true;
      openChainWindow(state.fighters[hit.attacker]);
    }
  }
  hits.forEach((hit, index) => {
    applyHit(state, hit, outcomes[index] ?? 'hit');
  });
}
