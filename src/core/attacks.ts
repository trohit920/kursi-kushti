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
  SPECIAL_MAX,
  SUPER_MAX,
} from './constants';
import { getMove } from './data/moves';
import {
  applyBlock,
  applyGuardBreak,
  applyPerfectBlock,
  type DefenseOutcome,
  resolveDefense,
} from './guard';
import { inflictDamage, outgoingDamage, settleRedTape, settleRollStacks } from './passives';
import { createTelegraph, findTelegraph, zoneContains } from './telegraphs';
import type {
  AttackButton,
  FighterDef,
  FighterState,
  Hit,
  InputFrame,
  MatchState,
  MoveDef,
  Telegraph,
} from './types';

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
function beginAttack(fighter: FighterState, button: AttackButton, def: FighterDef): void {
  const moveId = resolveChainMove(def, fighter.chain, button);
  if (fighter.chain.length > 0) fighter.knockbackX = fighter.facing * CHAIN_LUNGE_KNOCKBACK;
  fighter.chain = [...fighter.chain, button];
  fighter.bufferedButton = null;
  fighter.attack = { moveId, frame: 0, hasHit: false, connected: false };
  fighter.action = 'attack';
  fighter.actionTicks = 0;
  fighter.velocityX = 0;
}

/** Starts an attack on a rising-edge button press; ground and air attacks are both allowed. */
export function startAttack(fighter: FighterState, input: InputFrame, def: FighterDef): void {
  if (!canAct(fighter)) return;
  const button = pressedButton(fighter, input);
  if (button !== null) beginAttack(fighter, button, def);
}

/** Picks the zone move a fresh press starts: the super when ready, else the special when ready. */
function pickZoneMove(fighter: FighterState, input: InputFrame, def: FighterDef): MoveDef | null {
  const previous = fighter.previousInput;
  if (input.super && !previous.super && fighter.super >= SUPER_MAX) return getMove(def.superMoveId);
  if (input.special && !previous.special && fighter.special >= SPECIAL_MAX) {
    return getMove(def.specialMoveId);
  }
  return null;
}

/**
 * Starts a special or super on a fresh press when the fighter is free on the ground and the meter
 * is full: the meter is spent, the ground warning is posted and the start events are recorded.
 * Returns true when a move started. Never chains out of an attack, a stun or a block.
 */
export function tryStartZoneMove(state: MatchState, side: 0 | 1, input: InputFrame): boolean {
  const fighter = state.fighters[side];
  if (!canAct(fighter) || !fighter.grounded) return false;
  const move = pickZoneMove(fighter, input, state.defs[side]);
  if (move === null) return false;
  if (move.kind === 'super') fighter.super = 0;
  else fighter.special = 0;
  clearChain(fighter);
  fighter.attack = { moveId: move.id, frame: 0, hasHit: false, connected: false };
  fighter.action = 'attack';
  fighter.actionTicks = 0;
  fighter.velocityX = 0;
  state.events.push({ type: move.kind === 'super' ? 'superStart' : 'specialStart', fighter: side });
  const telegraph = createTelegraph(side, fighter, move, state.tick);
  if (telegraph !== null) {
    state.telegraphs.push(telegraph);
    state.events.push({ type: 'telegraph', ...telegraph });
  }
  return true;
}

/**
 * Buffers a press made while a connected attack is active or recovering, and starts it on the
 * first recovery frame (or at once if already recovering). Whiffs and finishers never cancel.
 */
export function chainCancel(fighter: FighterState, input: InputFrame, def: FighterDef): void {
  const attack = fighter.attack;
  if (attack === null || !attack.connected || fighter.chain.length >= CHAIN_LENGTH) return;
  const move = getMove(attack.moveId);
  if (move.zone !== null || attack.frame < move.startup) return;
  fighter.bufferedButton = pressedButton(fighter, input) ?? fighter.bufferedButton;
  if (fighter.bufferedButton !== null && attack.frame >= move.startup + move.active) {
    beginAttack(fighter, fighter.bufferedButton, def);
  }
}

/** Applies knockback to x with wall clamping, then decays it by one toward zero. */
export function applyKnockback(fighter: FighterState): void {
  if (fighter.knockbackX === 0) return;
  const target = fighter.x + fighter.knockbackX;
  fighter.x = Math.min(MAX_X, Math.max(MIN_X, target));
  const hitWall = fighter.x !== target;
  const decayed = Math.max(0, Math.abs(fighter.knockbackX) - KNOCKBACK_DECAY);
  const stops = hitWall || decayed === 0;
  fighter.knockbackX = stops ? 0 : Math.sign(fighter.knockbackX) * decayed;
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

/** True when a zone move's fixed warning covers the defender; the attacker's body is irrelevant. */
function zoneHits(
  telegraphs: readonly Telegraph[],
  attacker: 0 | 1,
  moveId: string,
  defender: FighterState,
): boolean {
  const telegraph = findTelegraph(telegraphs, attacker, moveId);
  return telegraph !== undefined && zoneContains(telegraph, defender);
}

/** Finds every hit this tick from the current, not yet resolved, state. */
export function findHits(
  fighters: [FighterState, FighterState],
  telegraphs: readonly Telegraph[],
  defs: readonly [FighterDef, FighterDef],
): Hit[] {
  const hits: Hit[] = [];
  for (const attacker of [0, 1] as const) {
    const defender = attacker === 0 ? 1 : 0;
    const source = fighters[attacker];
    if (!isLive(source) || source.attack === null) continue;
    const move = getMove(source.attack.moveId);
    const landed =
      move.zone === null
        ? overlaps(source, fighters[defender], move)
        : zoneHits(telegraphs, attacker, move.id, fighters[defender]);
    if (landed) {
      const passive = defs[attacker].passive;
      const damage = outgoingDamage(source, fighters[defender], move.damage, attacker, passive);
      hits.push({ attacker, defender, move, damage });
    }
  }
  return hits;
}

/** True while a super is in its startup frames: it takes hits without being cancelled or pushed. */
function hasStartupArmour(fighter: FighterState): boolean {
  const attack = fighter.attack;
  if (attack === null) return false;
  const move = getMove(attack.moveId);
  return move.kind === 'super' && attack.frame < move.startup;
}

/** Records a landed, unblocked hit. */
function pushHitEvent(state: MatchState, hit: Hit, attacker: FighterState): void {
  state.events.push({
    type: 'hit',
    attacker: hit.attacker,
    defender: hit.defender,
    moveId: hit.move.id,
    damage: hit.damage,
    x: state.fighters[hit.defender].x,
    y: attacker.y + Math.trunc((HITBOX_BOTTOM + HITBOX_TOP) / MIDPOINT_DIVISOR),
    blocked: false,
  });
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
  const flinch = inflictDamage(state, hit, hit.damage);
  attacker.comboHits += 1;
  if (hasStartupArmour(defender) || !flinch) {
    pushHitEvent(state, hit, attacker);
    return;
  }
  defender.action = 'hitstun';
  defender.actionTicks = move.hitstun;
  defender.attack = null;
  clearChain(defender);
  defender.knockbackX = attacker.facing * move.knockback;
  pushHitEvent(state, hit, attacker);
  if (outcome === 'guardBreak') applyGuardBreak(state, hit);
}

/** True when a defense outcome let the hit through to the defender. */
function isUnblocked(outcome: DefenseOutcome): boolean {
  return outcome === 'hit' || outcome === 'guardBreak';
}

/** Resolves all hits of the tick; every hit and its defense outcome is decided before any is applied. */
export function resolveHits(state: MatchState): void {
  const hits = findHits(state.fighters, state.telegraphs, state.defs);
  const outcomes = hits.map((hit) =>
    resolveDefense(hit.move, state.fighters[hit.defender], state.defs[hit.defender]),
  );
  for (const hit of hits) {
    const attack = state.fighters[hit.attacker].attack;
    if (attack !== null) {
      attack.hasHit = true;
      attack.connected = true;
      if (hit.move.zone === null) openChainWindow(state.fighters[hit.attacker]);
    }
  }
  hits.forEach((hit, index) => {
    applyHit(state, hit, outcomes[index] ?? 'hit');
  });
  settleRollStacks(
    state,
    hits.filter((_hit, index) => isUnblocked(outcomes[index] ?? 'hit')),
  );
  settleRedTape(
    state,
    hits.filter((_hit, index) => outcomes[index] !== 'perfect'),
  );
}
