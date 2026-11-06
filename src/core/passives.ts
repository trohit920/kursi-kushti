/**
 * Passive abilities as pure rules plus the thin helpers that route a hit's damage through them.
 * Only On a Roll (stacking damage) and Firewall Patch (a rechargeable shield) have behaviour so
 * far; the other passive ids exist but do nothing yet.
 */

import {
  PERCENT_SCALE,
  ROLL_MAX_STACKS,
  ROLL_PCT_PER_STACK,
  SHIELD_COOLDOWN_TICKS,
  SHIELD_HP,
} from './constants';
import { getFighterDef } from './data/fighters';
import { gainSuper } from './meters';
import type { FighterState, Hit, MatchState, PassiveId, PassiveState } from './types';

/** Result of damage arriving at a defender after its passive has acted. */
export interface IncomingResult {
  fighter: FighterState;
  /** Damage left to subtract from health. */
  damage: number;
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

/** Returns the damage an attacker's passive turns base damage into (integer, truncated). */
export function outgoingDamage(
  attacker: FighterState,
  _defender: FighterState,
  baseDamage: number,
): number {
  if (passiveOf(attacker) !== 'onARoll') return baseDamage;
  const percent = PERCENT_SCALE + ROLL_PCT_PER_STACK * attacker.passive.rollStacks;
  return Math.trunc((baseDamage * percent) / PERCENT_SCALE);
}

/** Runs damage through the defender's passive; returns a changed copy and never mutates the input. */
export function applyIncoming(defender: FighterState, damage: number): IncomingResult {
  const passive = { ...defender.passive };
  let remaining = damage;
  if (passiveOf(defender) === 'firewallPatch' && passive.shieldHp > 0) {
    const absorbed = Math.min(passive.shieldHp, damage);
    passive.shieldHp -= absorbed;
    remaining -= absorbed;
    if (passive.shieldHp === 0) passive.shieldCooldown = SHIELD_COOLDOWN_TICKS;
  }
  return { fighter: { ...defender, passive }, damage: remaining, flinch: true };
}

/** Returns a copy of the fighter after one tick of passive timers (the shield recharge). */
export function tickPassive(fighter: FighterState): FighterState {
  const passive = { ...fighter.passive };
  if (passive.shieldCooldown > 0) {
    passive.shieldCooldown -= 1;
    if (passive.shieldCooldown === 0) passive.shieldHp = SHIELD_HP;
  }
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

/**
 * Routes a hit's damage to the defender through its passive, then subtracts health and pays out
 * super meter: the attacker earns on shield plus health damage, the defender on health damage
 * only. Returns whether the defender should flinch.
 */
export function inflictDamage(state: MatchState, hit: Hit, damage: number): boolean {
  const attacker = state.fighters[hit.attacker];
  const defender = state.fighters[hit.defender];
  const shieldBefore = defender.passive.shieldHp;
  const incoming = applyIncoming(defender, damage);
  defender.passive = incoming.fighter.passive;
  const absorbed = damage - incoming.damage;
  const healthLost = Math.min(defender.health, incoming.damage);
  defender.health -= healthLost;
  attacker.super = gainSuper(attacker, absorbed + healthLost, 0);
  defender.super = gainSuper(defender, 0, healthLost);
  if (shieldBefore > 0 && defender.passive.shieldHp === 0) {
    state.events.push({ type: 'passive', player: hit.defender, passive: passiveOf(defender) });
  }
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
