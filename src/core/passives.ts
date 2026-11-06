/**
 * Passive abilities as pure rules plus the thin helpers that route a hit's damage through them.
 * Every roster passive is handled here: stacking damage, a rechargeable shield, flinch armour with
 * damage reduction, a one-time lethal save, a home-half damage bonus and a walking slow. The Hostel
 * Hustle and Retake tuning lives in the fighter data.
 */

import {
  ARENA_MIDDLE_X,
  ARMOR_COOLDOWN_TICKS,
  FAMILY_SEAT_HEALTH,
  HOME_TURF_BONUS_PCT,
  PERCENT_SCALE,
  RED_TAPE_SLOW_PCT,
  RED_TAPE_SLOW_TICKS,
  ROLL_MAX_STACKS,
  ROLL_PCT_PER_STACK,
  SHIELD_COOLDOWN_TICKS,
  SHIELD_HP,
  START_X,
  THICK_SKIN_REDUCTION_PCT,
} from './constants';
import { getFighterDef } from './data/fighters';
import { gainSuper } from './meters';
import type { FighterState, Hit, MatchState, PassiveId, PassiveState } from './types';

/** Result of damage arriving at a defender after its passive has acted. */
export interface IncomingResult {
  /** Copy of the defender with its passive state and health already updated. */
  fighter: FighterState;
  /** Damage left to subtract from health after the shield and any reduction (may exceed health). */
  damage: number;
  /** Damage the Firewall Patch shield soaked up. */
  absorbed: number;
  /** False when the hit should not cause hitstun or knockback. */
  flinch: boolean;
}

/** Returns the passive ability a fighter has. */
function passiveOf(fighter: FighterState): PassiveId {
  return getFighterDef(fighter.id).passive;
}

/** Builds the starting passive state of a fighter: no stacks, and a full shield for Firewall Patch. */
export function createPassiveState(fighterId: string): PassiveState {
  const isShielded = getFighterDef(fighterId).passive === 'firewallPatch';
  return {
    rollStacks: 0,
    shieldHp: isShielded ? SHIELD_HP : 0,
    shieldCooldown: 0,
    armorCooldown: 0,
    usedFamilySeat: false,
    slowTicks: 0,
  };
}

/** True when x is on the half of the arena that holds the start position of the given side. */
function isOnHomeHalf(x: number, side: 0 | 1): boolean {
  const homeIsLeft = START_X[side] < ARENA_MIDDLE_X;
  return homeIsLeft ? x < ARENA_MIDDLE_X : x >= ARENA_MIDDLE_X;
}

/** Scales a value by a percentage (integer, truncated). */
function scaleByPercent(value: number, percent: number): number {
  return Math.trunc((value * percent) / PERCENT_SCALE);
}

/**
 * Returns the damage an attacker's passive turns base damage into (integer, truncated). `side` is
 * the attacker's seat in the match, which fixes its Home Turf half for the whole match.
 */
export function outgoingDamage(
  attacker: FighterState,
  _defender: FighterState,
  baseDamage: number,
  side: 0 | 1,
): number {
  const passive = passiveOf(attacker);
  if (passive === 'onARoll') {
    const stackPercent = ROLL_PCT_PER_STACK * attacker.passive.rollStacks;
    return scaleByPercent(baseDamage, PERCENT_SCALE + stackPercent);
  }
  if (passive === 'homeTurf' && isOnHomeHalf(attacker.x, side)) {
    return scaleByPercent(baseDamage, PERCENT_SCALE + HOME_TURF_BONUS_PCT);
  }
  return baseDamage;
}

/** Walking speed in world units per tick: the fighter's own, cut by Red Tape while it is slowed. */
export function walkSpeedOf(fighter: FighterState): number {
  const base = getFighterDef(fighter.id).walkSpeed;
  if (fighter.passive.slowTicks <= 0) return base;
  return scaleByPercent(base, PERCENT_SCALE - RED_TAPE_SLOW_PCT);
}

/** Soaks damage into a Firewall Patch shield; returns what it absorbed and starts the recharge on a break. */
function absorbIntoShield(passive: PassiveState, damage: number): number {
  const absorbed = Math.min(passive.shieldHp, damage);
  passive.shieldHp -= absorbed;
  if (absorbed > 0 && passive.shieldHp === 0) passive.shieldCooldown = SHIELD_COOLDOWN_TICKS;
  return absorbed;
}

/** Spends the Thick Skin armour on a hit that would flinch; chip damage and a spent armour do not. */
function armourHolds(passive: PassiveState, damage: number, isChip: boolean): boolean {
  if (isChip || damage <= 0 || passive.armorCooldown > 0) return false;
  passive.armorCooldown = ARMOR_COOLDOWN_TICKS;
  return true;
}

/**
 * Runs damage through the defender's passive; returns a changed copy and never mutates the input.
 * Thick Skin trims the damage and may absorb the flinch (never for chip damage), Firewall Patch
 * soaks part of it, and Family Seat turns the first lethal hit of the match into a wake-up at 150
 * health. `isChip` marks damage dealt through a block.
 */
export function applyIncoming(
  defender: FighterState,
  damage: number,
  isChip = false,
): IncomingResult {
  const passive = { ...defender.passive };
  const kind = passiveOf(defender);
  const trimmed =
    kind === 'thickSkin'
      ? scaleByPercent(damage, PERCENT_SCALE - THICK_SKIN_REDUCTION_PCT)
      : damage;
  const absorbed = kind === 'firewallPatch' ? absorbIntoShield(passive, trimmed) : 0;
  const remaining = trimmed - absorbed;
  const flinch = !(kind === 'thickSkin' && armourHolds(passive, remaining, isChip));
  const seatSaves =
    kind === 'familySeat' && !passive.usedFamilySeat && remaining >= defender.health;
  if (seatSaves) passive.usedFamilySeat = true;
  const health = seatSaves ? FAMILY_SEAT_HEALTH : Math.max(0, defender.health - remaining);
  return { fighter: { ...defender, passive, health }, damage: remaining, absorbed, flinch };
}

/** Returns a copy of the fighter after one tick of passive timers: shield recharge, armour and slow. */
export function tickPassive(fighter: FighterState): FighterState {
  const passive = { ...fighter.passive };
  if (passive.shieldCooldown > 0) {
    passive.shieldCooldown -= 1;
    if (passive.shieldCooldown === 0) passive.shieldHp = SHIELD_HP;
  }
  passive.armorCooldown = Math.max(0, passive.armorCooldown - 1);
  passive.slowTicks = Math.max(0, passive.slowTicks - 1);
  return { ...fighter, passive };
}

/** Ticks a fighter's passive timers in place and announces a returning shield. */
export function advancePassive(state: MatchState, side: 0 | 1): void {
  const fighter = state.fighters[side];
  const shieldBefore = fighter.passive.shieldHp;
  fighter.passive = tickPassive(fighter).passive;
  if (shieldBefore === 0 && fighter.passive.shieldHp > 0) {
    state.events.push({ type: 'passive', player: side, passive: passiveOf(fighter) });
  }
}

/** Announces a defender's passive trigger (shield break, armour spent, seat used) between two states. */
function announceTrigger(
  state: MatchState,
  player: 0 | 1,
  before: PassiveState,
  after: PassiveState,
): void {
  const shieldBroke = before.shieldHp > 0 && after.shieldHp === 0;
  const armourSpent = before.armorCooldown === 0 && after.armorCooldown > 0;
  const seatUsed = !before.usedFamilySeat && after.usedFamilySeat;
  if (!shieldBroke && !armourSpent && !seatUsed) return;
  state.events.push({ type: 'passive', player, passive: passiveOf(state.fighters[player]) });
}

/**
 * Routes a hit's damage to the defender through its passive, then sets health and pays out super
 * meter: the attacker earns on shield plus health damage, the defender on health damage only.
 * `isChip` marks damage dealt through a block. Returns whether the defender should flinch.
 */
export function inflictDamage(
  state: MatchState,
  hit: Hit,
  damage: number,
  isChip = false,
): boolean {
  const attacker = state.fighters[hit.attacker];
  const defender = state.fighters[hit.defender];
  const before = defender.passive;
  const incoming = applyIncoming(defender, damage, isChip);
  const healthLost = Math.min(defender.health, incoming.damage);
  defender.passive = incoming.fighter.passive;
  defender.health = incoming.fighter.health;
  attacker.super = gainSuper(attacker, incoming.absorbed + healthLost, 0);
  defender.super = gainSuper(defender, 0, healthLost);
  announceTrigger(state, hit.defender, before, defender.passive);
  return incoming.flinch;
}

/**
 * Updates On a Roll stacks after all of a tick's hits are applied, so the result never depends on
 * hit order: a fighter that took an unblocked hit loses its stacks, then one that landed an
 * unblocked hit gains one.
 */
export function settleRollStacks(state: MatchState, connected: readonly Hit[]): void {
  for (const hit of connected) {
    const defender = state.fighters[hit.defender];
    if (passiveOf(defender) === 'onARoll') defender.passive.rollStacks = 0;
  }
  for (const hit of connected) {
    const attacker = state.fighters[hit.attacker];
    if (passiveOf(attacker) !== 'onARoll' || attacker.passive.rollStacks >= ROLL_MAX_STACKS) {
      continue;
    }
    attacker.passive.rollStacks += 1;
    state.events.push({ type: 'passive', player: hit.attacker, passive: 'onARoll' });
  }
}

/** Starts the Red Tape slow on the defender of every connected hit whose attacker has Red Tape. */
export function settleRedTape(state: MatchState, connected: readonly Hit[]): void {
  for (const hit of connected) {
    if (passiveOf(state.fighters[hit.attacker]) !== 'redTape') continue;
    state.fighters[hit.defender].passive.slowTicks = RED_TAPE_SLOW_TICKS;
    state.events.push({ type: 'passive', player: hit.attacker, passive: 'redTape' });
  }
}
