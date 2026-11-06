/**
 * Pure view-model of the HUD: turns a match state into the numbers and flags the page shows
 * (bar percentages, ready lights, combo counts, timer, round pips and passive status text).
 * It touches no DOM, so everything the HUD decides can be tested.
 */

import {
  PERCENT_SCALE,
  SHIELD_HP,
  SPECIAL_MAX,
  SUPER_MAX,
  TICKS_PER_SECOND,
} from '../core/constants';
import type { FighterState, MatchState, PassiveId } from '../core/types';

/** What the HUD shows for one fighter. */
export interface FighterHudModel {
  /** Health as a whole percent, clamped to 0..100. */
  healthPct: number;
  /** Special meter as a whole percent, clamped to 0..100. */
  specialPct: number;
  /** Super meter as a whole percent, clamped to 0..100. */
  superPct: number;
  specialReady: boolean;
  superReady: boolean;
  /** Hits this fighter has landed in the current combo. */
  comboHits: number;
  roundWins: number;
  /** Short passive status such as "Roll x3" or "Shield 50%"; empty when there is nothing to show. */
  passiveText: string;
}

/** What the HUD shows for the whole match. */
export interface HudModel {
  fighters: [FighterHudModel, FighterHudModel];
  /** Whole seconds left in the round, never negative. */
  timerSeconds: number;
}

/** Whole seconds to show on the round timer, rounded up and never negative. */
export function timerSeconds(ticksLeft: number): number {
  return Math.max(0, Math.ceil(ticksLeft / TICKS_PER_SECOND));
}

/** Health as a share of maximum, clamped to 0..1, and 0 when maximum is not positive. */
export function healthFraction(health: number, maxHealth: number): number {
  if (maxHealth <= 0) return 0;
  return Math.min(1, Math.max(0, health / maxHealth));
}

/** Rounds value out of maximum to a whole percent, clamped to 0..100. */
export function percentOf(value: number, maximum: number): number {
  return Math.round(healthFraction(value, maximum) * PERCENT_SCALE);
}

/** Status text of the fighter's passive: roll stacks, or the shield share or its reboot time. */
function passiveText(fighter: FighterState, passive: PassiveId): string {
  if (passive === 'onARoll') {
    return fighter.passive.rollStacks > 0 ? `Roll x${fighter.passive.rollStacks}` : '';
  }
  if (passive !== 'firewallPatch') return '';
  if (fighter.passive.shieldHp > 0) {
    return `Shield ${percentOf(fighter.passive.shieldHp, SHIELD_HP)}%`;
  }
  return fighter.passive.shieldCooldown > 0
    ? `Shield back in ${timerSeconds(fighter.passive.shieldCooldown)}s`
    : '';
}

/** A blank fighter model to be written into. */
function blankFighterModel(): FighterHudModel {
  return {
    healthPct: 0,
    specialPct: 0,
    superPct: 0,
    specialReady: false,
    superReady: false,
    comboHits: 0,
    roundWins: 0,
    passiveText: '',
  };
}

/** A blank model to be written into, frame after frame, so the HUD allocates nothing. */
export function blankHudModel(): HudModel {
  return { fighters: [blankFighterModel(), blankFighterModel()], timerSeconds: 0 };
}

/** Writes one fighter's HUD model. */
function writeFighterModel(
  out: FighterHudModel,
  fighter: FighterState,
  wins: number,
  passive: PassiveId,
): void {
  out.healthPct = percentOf(fighter.health, fighter.maxHealth);
  out.specialPct = percentOf(fighter.special, SPECIAL_MAX);
  out.superPct = percentOf(fighter.super, SUPER_MAX);
  out.specialReady = fighter.special >= SPECIAL_MAX;
  out.superReady = fighter.super >= SUPER_MAX;
  out.comboHits = fighter.comboHits;
  out.roundWins = wins;
  out.passiveText = passiveText(fighter, passive);
}

/** Works out everything the HUD shows from a match state, writing into out when given. */
export function hudModel(state: MatchState, out: HudModel = blankHudModel()): HudModel {
  const [first, second] = out.fighters;
  writeFighterModel(first, state.fighters[0], state.roundWins[0], state.defs[0].passive);
  writeFighterModel(second, state.fighters[1], state.roundWins[1], state.defs[1].passive);
  out.timerSeconds = timerSeconds(state.roundTicksLeft);
  return out;
}

/** Shows or hides a node, writing to the page only when that changes. */
export function setHidden(node: { hidden: boolean | string }, hidden: boolean): void {
  if (node.hidden !== hidden) node.hidden = hidden;
}
