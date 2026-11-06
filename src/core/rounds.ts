/**
 * Round rules: intro and round-end countdowns, KO and timeout detection, best-of-three scoring
 * and fighter reset between rounds. All functions mutate the already-cloned match they receive.
 */

import {
  INTRO_TICKS,
  MAX_ROUNDS,
  ROUND_END_TICKS,
  ROUND_TICKS,
  ROUNDS_TO_WIN,
  START_X,
  START_Z,
} from './constants';
import { DIRECTION_SCALE } from './geometry';
import { createPassiveState } from './passives';
import { applyKnockback, integrate, stopWalking, updateMovementAction } from './physics';
import {
  type CarriedFighter,
  type FighterDef,
  type FighterState,
  type MatchState,
  NO_INPUT,
} from './types';

/** Index of a fighter in the match. */
type Side = 0 | 1;

/** Builds a fighter standing at x on the middle line, facing the given side, at full health. */
export function createFighter(def: FighterDef, x: number, facing: 1 | -1): FighterState {
  return {
    id: def.id,
    x,
    y: 0,
    z: START_Z,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    knockbackX: 0,
    knockbackZ: 0,
    knockbackSpeed: 0,
    knockbackDirX: 0,
    knockbackDirZ: 0,
    facing,
    facingX: facing * DIRECTION_SCALE,
    facingZ: 0,
    grounded: true,
    health: def.maxHealth,
    maxHealth: def.maxHealth,
    action: 'idle',
    actionTicks: 0,
    attack: null,
    previousInput: { ...NO_INPUT },
    special: 0,
    super: 0,
    chain: [],
    chainTicksLeft: 0,
    bufferedButton: null,
    attackBuffer: null,
    comboHits: 0,
    parryHeldTicks: 0,
    parryLockoutTicks: 0,
    perfectWindow: false,
    passive: createPassiveState(def.passive),
  };
}

/** Gives a fresh fighter what it carried over from the fight before, in a run of fights. */
export function withCarried(fresh: FighterState, carried: CarriedFighter): FighterState {
  return {
    ...fresh,
    health: Math.min(fresh.maxHealth, carried.health),
    special: carried.special,
    super: carried.super,
    passive: { ...fresh.passive, usedFamilySeat: carried.usedFamilySeat },
  };
}

/** Gives a fresh round fighter the state that outlasts a round: the super meter and a spent Family Seat. */
function carryOver(fresh: FighterState, previous: FighterState): FighterState {
  const passive = { ...fresh.passive, usedFamilySeat: previous.passive.usedFamilySeat };
  return { ...fresh, super: previous.super, passive };
}

/** Resets both fighters to their start positions and full health; special restarts, super stays. */
function resetFighters(state: MatchState): void {
  const [first, second] = state.fighters;
  state.fighters = [
    carryOver(createFighter(state.defs[0], START_X[0], 1), first),
    carryOver(createFighter(state.defs[1], START_X[1], -1), second),
  ];
}

/** Counts the intro down and starts the fight when it ends. */
export function advanceIntro(state: MatchState): void {
  state.phaseTicks += 1;
  if (state.phaseTicks < INTRO_TICKS) return;
  state.phase = 'fight';
  state.phaseTicks = 0;
  state.events.push({ type: 'roundStart' });
}

/** Marks every fighter at zero health as KO'd and records a ko event for each. */
function applyKnockouts(state: MatchState): boolean {
  let anyKo = false;
  for (const side of [0, 1] as const) {
    const fighter = state.fighters[side];
    if (fighter.health > 0) continue;
    anyKo = true;
    fighter.action = 'ko';
    fighter.actionTicks = 0;
    fighter.attack = null;
    stopWalking(fighter);
    state.events.push({ type: 'ko', fighter: side });
  }
  return anyKo;
}

/** Picks the round winner by health share of maxHealth (integer cross-multiplication). */
export function winnerByHealth(state: MatchState): Side | null {
  const [first, second] = state.fighters;
  const firstScore = first.health * second.maxHealth;
  const secondScore = second.health * first.maxHealth;
  if (firstScore === secondScore) return null;
  return firstScore > secondScore ? 0 : 1;
}

/** Picks the winner of a round that ended by KO: the fighter still standing, or none. */
function winnerByKnockout(state: MatchState): Side | null {
  const firstDown = state.fighters[0].health <= 0;
  const secondDown = state.fighters[1].health <= 0;
  if (firstDown && secondDown) return null;
  return firstDown ? 1 : 0;
}

/** Records the round result, awards the point and moves to the round-end phase. */
export function endRound(state: MatchState, winner: Side | null): void {
  if (winner !== null) state.roundWins[winner] += 1;
  state.phase = 'roundEnd';
  state.phaseTicks = 0;
  state.telegraphs = [];
  state.events.push({ type: 'roundEnd', winner });
}

/** Counts the fight clock down and ends the round on a KO or when time runs out. */
export function checkRoundEnd(state: MatchState): void {
  state.roundTicksLeft = Math.max(0, state.roundTicksLeft - 1);
  if (applyKnockouts(state)) {
    endRound(state, winnerByKnockout(state));
  } else if (state.roundTicksLeft === 0) {
    endRound(state, winnerByHealth(state));
  }
}

/** True when a fighter has enough wins or the round limit has been reached. */
function isMatchOver(state: MatchState): boolean {
  const mostWins = Math.max(state.roundWins[0], state.roundWins[1]);
  return mostWins >= ROUNDS_TO_WIN || state.round >= (state.maxRounds ?? MAX_ROUNDS);
}

/** Ends the match, naming the player with more round wins or flagging a draw. */
function endMatch(state: MatchState): void {
  const [first, second] = state.roundWins;
  state.phase = 'matchEnd';
  state.phaseTicks = 0;
  state.isDraw = first === second;
  state.winner = state.isDraw ? null : first > second ? 0 : 1;
  state.events.push({ type: 'matchEnd', winner: state.winner });
}

/** Starts the next round: new intro, full health, start positions, fresh clock. */
function startNextRound(state: MatchState): void {
  state.round += 1;
  state.phase = 'intro';
  state.phaseTicks = 0;
  state.roundTicksLeft = ROUND_TICKS;
  state.telegraphs = [];
  resetFighters(state);
}

/** During round end every fighter stops walking, falls until landing, and knockback decays out. */
function settleFighters(state: MatchState): void {
  for (const fighter of state.fighters) {
    stopWalking(fighter);
    if (!fighter.grounded) integrate(fighter);
    applyKnockback(fighter);
    updateMovementAction(fighter);
  }
}

/** Counts the round-end pause down, then ends the match or starts the next round. */
export function advanceRoundEnd(state: MatchState): void {
  settleFighters(state);
  state.phaseTicks += 1;
  if (state.phaseTicks < ROUND_END_TICKS) return;
  if (isMatchOver(state)) endMatch(state);
  else startNextRound(state);
}
