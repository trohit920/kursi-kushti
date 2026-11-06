/**
 * Defensive rules: holding parry to block, the perfect-block timing window, and how a hit lands on
 * a guard (chip damage, perfect block, guard break). Functions mutate the fighter or match they are
 * given, which the step function has already copied.
 */

import { clearChain } from './combos';
import {
  BLOCK_KNOCKBACK_DIVISOR,
  CHIP_DIVISOR,
  GUARD_BROKEN_TICKS,
  HITBOX_BOTTOM,
  HITBOX_TOP,
  MIDPOINT_DIVISOR,
  PARRY_REPRESS_LOCKOUT_TICKS,
  PERFECT_BLOCK_WINDOW_TICKS,
  PERFECT_STUN_TICKS,
  RETAKE_WINDOW_TICKS,
  SUPER_MAX,
} from './constants';
import { inflictDamage } from './passives';
import { launchKnockback, stopWalking } from './physics';
import type { FighterDef, FighterState, Hit, InputFrame, MatchState, MoveDef } from './types';

/** How an incoming hit is received by its defender. */
export type DefenseOutcome = 'hit' | 'block' | 'perfect' | 'guardBreak';

/** parryHeldTicks stops counting one past the widest perfect window of any fighter. */
const PARRY_HELD_CAP = Math.max(PERFECT_BLOCK_WINDOW_TICKS, RETAKE_WINDOW_TICKS) + 1;

/** True while the defender is guarding: holding block or recovering from a blocked hit. */
function isGuarding(fighter: FighterState): boolean {
  return fighter.action === 'block' || fighter.action === 'blockstun';
}

/** True when the fighter could start a block now: standing on the ground and free to act. */
function canStartBlock(fighter: FighterState): boolean {
  return fighter.grounded && (fighter.action === 'idle' || fighter.action === 'walk');
}

/** Drops the block: parry timing resets and a held block returns to idle. */
function releaseParry(fighter: FighterState): void {
  fighter.parryHeldTicks = 0;
  fighter.perfectWindow = false;
  if (fighter.action === 'block') {
    fighter.action = 'idle';
    fighter.actionTicks = 0;
  }
}

/** Sets the parry timing for a block that is starting or continuing this tick. */
function advanceParryTiming(fighter: FighterState, freshPress: boolean, windowTicks: number): void {
  if (freshPress) {
    const earned = fighter.parryLockoutTicks === 0;
    fighter.parryHeldTicks = earned ? 0 : PARRY_HELD_CAP;
    fighter.parryLockoutTicks = PARRY_REPRESS_LOCKOUT_TICKS;
  } else if (isGuarding(fighter) || fighter.perfectWindow) {
    fighter.parryHeldTicks = Math.min(PARRY_HELD_CAP, fighter.parryHeldTicks + 1);
  } else {
    fighter.parryHeldTicks = PARRY_HELD_CAP;
  }
  fighter.perfectWindow = fighter.parryHeldTicks <= windowTicks;
}

/**
 * Starts, holds or releases the block from this tick's parry input. A fighter free on the ground
 * with parry down is blocking, however the hold began; only a true rising edge outside the
 * re-press lockout earns the perfect window (the press tick is tick 0). A hold carried through an
 * attack, a stun or a jump landing blocks normally. Nothing starts in the air, in an attack or
 * in any stun, and the block lasts as long as parry stays down.
 */
export function updateParry(fighter: FighterState, input: InputFrame, def: FighterDef): void {
  fighter.parryLockoutTicks = Math.max(0, fighter.parryLockoutTicks - 1);
  if (!input.parry) {
    releaseParry(fighter);
    return;
  }
  if (!isGuarding(fighter) && !canStartBlock(fighter)) {
    fighter.parryHeldTicks = 0;
    fighter.perfectWindow = false;
    return;
  }
  advanceParryTiming(fighter, !fighter.previousInput.parry, def.perfectWindowTicks);
  if (fighter.action !== 'blockstun') {
    fighter.action = 'block';
    fighter.actionTicks = 0;
  }
  stopWalking(fighter);
}

/**
 * Decides how a hit lands: a perfect block beats everything, a guard-break move breaks any other
 * guard, a plain move is blocked, and an unguarded defender is simply hit. Facing is not checked.
 * The defender's static definition sets how old a parry can be and still be perfect (Retake's
 * window is wider than the default).
 */
export function resolveDefense(
  attackMove: MoveDef,
  defender: FighterState,
  def: FighterDef,
): DefenseOutcome {
  if (!isGuarding(defender)) return 'hit';
  if (defender.action === 'block' && defender.parryHeldTicks <= def.perfectWindowTicks) {
    return 'perfect';
  }
  return attackMove.guardBreak ? 'guardBreak' : 'block';
}

/** Applies a normal block: chip damage through any passive, blockstun and halved knockback. */
export function applyBlock(state: MatchState, hit: Hit): void {
  const attacker = state.fighters[hit.attacker];
  const defender = state.fighters[hit.defender];
  const chip = Math.trunc(hit.damage / CHIP_DIVISOR);
  inflictDamage(state, hit, chip, true);
  defender.action = 'blockstun';
  defender.actionTicks = hit.move.blockstun;
  const speed = Math.trunc(hit.move.knockback / BLOCK_KNOCKBACK_DIVISOR);
  launchKnockback(defender, hit.dirX, hit.dirZ, speed);
  state.events.push({
    type: 'block',
    attacker: hit.attacker,
    defender: hit.defender,
    moveId: hit.move.id,
    damage: chip,
    x: defender.x,
    z: defender.z,
    y: attacker.y + Math.trunc((HITBOX_BOTTOM + HITBOX_TOP) / MIDPOINT_DIVISOR),
  });
}

/** Applies a perfect block: no damage, the attacker is stunned and loses the chain, defender gains super. */
export function applyPerfectBlock(state: MatchState, hit: Hit): void {
  const attacker = state.fighters[hit.attacker];
  const defender = state.fighters[hit.defender];
  attacker.attack = null;
  attacker.action = 'hitstun';
  attacker.actionTicks = PERFECT_STUN_TICKS;
  state.fighters[hit.defender].parryLockoutTicks = 0;
  clearChain(attacker);
  const bonus = state.defs[hit.defender].perfectSuperBonus;
  defender.super = Math.min(SUPER_MAX, defender.super + bonus);
  state.events.push({ type: 'perfectBlock', defender: hit.defender });
}

/** Puts the defender of an already-applied full-damage hit into the guard-broken state. */
export function applyGuardBreak(state: MatchState, hit: Hit): void {
  const defender = state.fighters[hit.defender];
  const attack = state.fighters[hit.attacker].attack;
  if (attack !== null) attack.brokeGuard = true;
  defender.action = 'guardBroken';
  defender.actionTicks = GUARD_BROKEN_TICKS;
  defender.parryHeldTicks = 0;
  defender.perfectWindow = false;
  state.events.push({ type: 'guardBreak', defender: hit.defender });
}
