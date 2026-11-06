/**
 * Attack lifecycle and hit resolution. Starting, advancing and ending attacks mutate a fighter
 * in place; hit detection is pure and runs on the pre-resolution state so a tick's outcomes never
 * depend on player index.
 */

import { clearChain, openChainWindow, resolveChainMove } from './combos';
import {
  ATTACK_INPUT_BUFFER_TICKS,
  CHAIN_LENGTH,
  CHAIN_LUNGE_KNOCKBACK,
  FIGHTER_HALF_WIDTH,
  FIGHTER_HEIGHT,
  FULL_CHAIN_RECOVERY_BONUS,
  GUARD_BREAK_RECOVERY_BONUS,
  HIT_HALF_DEPTH,
  HITBOX_BOTTOM,
  HITBOX_TOP,
  MIDPOINT_DIVISOR,
  PERCENT_SCALE,
  SPECIAL_MAX,
  SUPER_MAX,
} from './constants';
import { getMove } from './data/moves';
import { boxHitsCircle, type FloorBox } from './geometry';
import {
  applyBlock,
  applyGuardBreak,
  applyPerfectBlock,
  type DefenseOutcome,
  resolveDefense,
} from './guard';
import { inflictDamage, outgoingDamage, settleRedTape, settleRollStacks } from './passives';
import { aimAt, type FloorPoint, launchKnockback, stopWalking } from './physics';
import { createTelegraph, findTelegraph, zoneContains } from './telegraphs';
import type {
  ActiveAttack,
  AttackButton,
  FighterDef,
  FighterState,
  Hit,
  InputFrame,
  MatchState,
  MoveDef,
  Telegraph,
} from './types';

/** What a mode changes about hits this tick, per attacking seat; classic changes nothing. */
export interface HitAdjust {
  /** Extra floor reach of a melee hit, in world units. */
  reachBonus: readonly [number, number];
  /** Extra damage, in percent. */
  damageBonusPct: readonly [number, number];
  /** Seats no hit can land on this tick. */
  immune: readonly [boolean, boolean];
}

/** Hits exactly as the moves define them. */
export const NO_HIT_ADJUST: HitAdjust = {
  reachBonus: [0, 0],
  damageBonusPct: [0, 0],
  immune: [false, false],
};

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

/** Extra recovery ticks an attack earns: a connected full chain and a broken guard both cost the attacker time. */
function recoveryBonus(fighter: FighterState, attack: ActiveAttack): number {
  const chainBonus =
    attack.connected && fighter.chain.length >= CHAIN_LENGTH ? FULL_CHAIN_RECOVERY_BONUS : 0;
  return chainBonus + (attack.brokeGuard ? GUARD_BREAK_RECOVERY_BONUS : 0);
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
  if (attack.frame < move.startup + move.active + move.recovery + recoveryBonus(fighter, attack)) {
    return;
  }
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

/** Aims at the opponent and commits the fighter to a move along that direction. */
function commitToMove(fighter: FighterState, moveId: string, foe: FloorPoint): void {
  aimAt(fighter, foe);
  fighter.attack = {
    moveId,
    frame: 0,
    hasHit: false,
    connected: false,
    brokeGuard: false,
    dirX: fighter.facingX,
    dirZ: fighter.facingZ,
  };
  fighter.action = 'attack';
  fighter.actionTicks = 0;
  fighter.attackBuffer = null;
  stopWalking(fighter);
}

/** Starts the attack a button becomes given the current chain; a chain step lunges along its aim. */
function beginAttack(
  fighter: FighterState,
  button: AttackButton,
  def: FighterDef,
  foe: FloorPoint,
): void {
  const moveId = resolveChainMove(def, fighter.chain, button);
  commitToMove(fighter, moveId, foe);
  if (fighter.chain.length > 0) {
    launchKnockback(fighter, fighter.facingX, fighter.facingZ, CHAIN_LUNGE_KNOCKBACK);
  }
  fighter.chain = [...fighter.chain, button];
  fighter.bufferedButton = null;
}

/** Starts an attack on a fresh press, or on one remembered from the last few ticks of a stun or recovery. */
export function startAttack(
  fighter: FighterState,
  input: InputFrame,
  def: FighterDef,
  foe: FloorPoint,
): void {
  if (!canAct(fighter)) return;
  const button = pressedButton(fighter, input) ?? fighter.attackBuffer?.button ?? null;
  fighter.attackBuffer = null;
  if (button !== null) beginAttack(fighter, button, def, foe);
}

/** Ages the remembered press by one tick and forgets it once it is older than the buffer. */
export function tickAttackBuffer(fighter: FighterState): void {
  const buffer = fighter.attackBuffer;
  if (buffer === null) return;
  buffer.ticksLeft -= 1;
  if (buffer.ticksLeft < 0) fighter.attackBuffer = null;
}

/** True when a connected attack may cancel into the next hit of the chain with a press now. */
function canChainCancel(fighter: FighterState): boolean {
  const attack = fighter.attack;
  if (attack === null || !attack.connected || fighter.chain.length >= CHAIN_LENGTH) return false;
  const move = getMove(attack.moveId);
  return move.zone === null && attack.frame >= move.startup;
}

/**
 * Remembers an attack press made while the fighter cannot act (hitstun, blockstun, guard broken or
 * recovering), unless the press belongs to a chain cancel. It fires on the first free tick if the
 * fighter becomes free within ATTACK_INPUT_BUFFER_TICKS; during the stun it still cannot act.
 */
export function rememberAttackPress(fighter: FighterState, input: InputFrame): void {
  const button = pressedButton(fighter, input);
  if (button === null || fighter.action === 'block' || canChainCancel(fighter)) return;
  fighter.attackBuffer = { button, ticksLeft: ATTACK_INPUT_BUFFER_TICKS };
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
export function tryStartZoneMove(
  state: MatchState,
  side: 0 | 1,
  input: InputFrame,
  foe: FloorPoint,
): boolean {
  const fighter = state.fighters[side];
  if (!canAct(fighter) || !fighter.grounded) return false;
  const move = pickZoneMove(fighter, input, state.defs[side]);
  if (move === null) return false;
  if (move.kind === 'super') fighter.super = 0;
  else fighter.special = 0;
  clearChain(fighter);
  commitToMove(fighter, move.id, foe);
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
export function chainCancel(
  fighter: FighterState,
  input: InputFrame,
  def: FighterDef,
  foe: FloorPoint,
): void {
  const attack = fighter.attack;
  if (attack === null || !canChainCancel(fighter)) return;
  const move = getMove(attack.moveId);
  fighter.bufferedButton = pressedButton(fighter, input) ?? fighter.bufferedButton;
  if (fighter.bufferedButton !== null && attack.frame >= move.startup + move.active) {
    beginAttack(fighter, fighter.bufferedButton, def, foe);
  }
}

/** True when the attack is in its active frames and has not yet hit. */
function isLive(fighter: FighterState): boolean {
  const attack = fighter.attack;
  if (attack === null || attack.hasHit) return false;
  const move = getMove(attack.moveId);
  return attack.frame >= move.startup && attack.frame < move.startup + move.active;
}

/**
 * True when the attacker's hitbox overlaps the defender's hurtbox: on the floor, a box along the
 * attack's fixed direction from where the attacker is now; in the air, the height bands.
 */
function overlaps(
  attacker: FighterState,
  defender: FighterState,
  move: MoveDef,
  attack: ActiveAttack,
  reachBonus: number,
): boolean {
  const vertical =
    attacker.y + HITBOX_BOTTOM < defender.y + FIGHTER_HEIGHT &&
    attacker.y + HITBOX_TOP > defender.y;
  if (!vertical) return false;
  const box: FloorBox = {
    originX: attacker.x,
    originZ: attacker.z,
    dirX: attack.dirX,
    dirZ: attack.dirZ,
    near: 0,
    far: move.reach + reachBonus,
    halfDepth: HIT_HALF_DEPTH,
  };
  return boxHitsCircle(box, defender.x, defender.z, FIGHTER_HALF_WIDTH);
}

/** Damage with a bonus share added, in whole numbers. */
function withDamageBonus(damage: number, bonusPct: number): number {
  return Math.trunc((damage * (PERCENT_SCALE + bonusPct)) / PERCENT_SCALE);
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

/**
 * Finds every hit this tick from the current, not yet resolved, state. A fighter on the floor, which
 * happens only in a mode with a count, cannot be hit.
 */
export function findHits(
  fighters: [FighterState, FighterState],
  telegraphs: readonly Telegraph[],
  defs: readonly [FighterDef, FighterDef],
  adjust: HitAdjust = NO_HIT_ADJUST,
): Hit[] {
  const hits: Hit[] = [];
  for (const attacker of [0, 1] as const) {
    const defender = attacker === 0 ? 1 : 0;
    const source = fighters[attacker];
    if (!isLive(source) || source.attack === null) continue;
    if (fighters[defender].action === 'ko' || adjust.immune[defender]) continue;
    const move = getMove(source.attack.moveId);
    const landed =
      move.zone === null
        ? overlaps(source, fighters[defender], move, source.attack, adjust.reachBonus[attacker])
        : zoneHits(telegraphs, attacker, move.id, fighters[defender]);
    if (landed) {
      const passive = defs[attacker].passive;
      const base = outgoingDamage(source, fighters[defender], move.damage, attacker, passive);
      const damage = withDamageBonus(base, adjust.damageBonusPct[attacker]);
      const { dirX, dirZ } = source.attack;
      hits.push({ attacker, defender, move, dirX, dirZ, damage });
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
    z: state.fighters[hit.defender].z,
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
  launchKnockback(defender, hit.dirX, hit.dirZ, move.knockback);
  pushHitEvent(state, hit, attacker);
  if (outcome === 'guardBreak') applyGuardBreak(state, hit);
}

/** True when a defense outcome let the hit through to the defender. */
function isUnblocked(outcome: DefenseOutcome): boolean {
  return outcome === 'hit' || outcome === 'guardBreak';
}

/**
 * Resolves all hits of the tick; every hit and its defense outcome is decided before any is applied.
 * Returns the hits, blocked or not, so a mode can count them.
 */
export function resolveHits(state: MatchState, adjust: HitAdjust = NO_HIT_ADJUST): readonly Hit[] {
  const hits = findHits(state.fighters, state.telegraphs, state.defs, adjust);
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
  return hits;
}
