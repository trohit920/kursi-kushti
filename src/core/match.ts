/**
 * Match creation and the per-tick step orchestrator. stepMatch copies the state, runs the
 * physics helpers in order, and returns the new state without touching its input.
 */

import {
  advanceAttack,
  applyKnockback,
  canAct,
  chainCancel,
  resolveHits,
  startAttack,
  tickActionTimers,
  tryStartZoneMove,
} from './attacks';
import { resetStaleCombos, tickChainWindow } from './combos';
import { ROUND_TICKS, START_X } from './constants';
import { updateParry } from './guard';
import { rechargedSpecial } from './meters';
import { advancePassive } from './passives';
import {
  applyJumpInput,
  applyWalkInput,
  integrate,
  separateFighters,
  updateFacing,
  updateMovementAction,
} from './physics';
import { advanceIntro, advanceRoundEnd, checkRoundEnd, createFighter } from './rounds';
import { pruneTelegraphs } from './telegraphs';
import { type FighterState, type InputFrame, type MatchState, NO_INPUT } from './types';

/** Match setup: fighter ids and the seed for the random generator. */
export interface MatchConfig {
  fighterIds: [string, string];
  seed: number;
}

/** Creates a fresh match in the intro phase. */
export function createMatch(config: MatchConfig): MatchState {
  return {
    tick: 0,
    seed: config.seed,
    rngState: config.seed >>> 0,
    phase: 'intro',
    phaseTicks: 0,
    round: 1,
    roundTicksLeft: ROUND_TICKS,
    roundWins: [0, 0],
    winner: null,
    isDraw: false,
    fighters: [
      createFighter(config.fighterIds[0], START_X[0], 1),
      createFighter(config.fighterIds[1], START_X[1], -1),
    ],
    telegraphs: [],
    events: [],
  };
}

/** Copies a fighter, including nested input and attack data. */
function cloneFighter(fighter: FighterState): FighterState {
  return {
    ...fighter,
    previousInput: { ...fighter.previousInput },
    chain: [...fighter.chain],
    passive: { ...fighter.passive },
    attack: fighter.attack === null ? null : { ...fighter.attack },
  };
}

/** Copies a match so the step can mutate freely; events start empty each step. */
function cloneMatch(state: MatchState): MatchState {
  return {
    ...state,
    roundWins: [state.roundWins[0], state.roundWins[1]],
    fighters: [cloneFighter(state.fighters[0]), cloneFighter(state.fighters[1])],
    telegraphs: state.telegraphs.map((entry) => ({ ...entry })),
    events: [],
  };
}

/** Runs one fighter's timers, input handling and movement for the tick. */
function stepFighter(state: MatchState, side: 0 | 1, input: InputFrame): void {
  const fighter = state.fighters[side];
  fighter.special = rechargedSpecial(fighter);
  advancePassive(state, side);
  tickActionTimers(fighter);
  tickChainWindow(fighter);
  advanceAttack(fighter);
  updateParry(fighter, input);
  if (canAct(fighter)) {
    applyWalkInput(fighter, input);
    applyJumpInput(fighter, input);
    if (!tryStartZoneMove(state, side, input)) startAttack(fighter, input);
  } else {
    fighter.velocityX = 0;
    chainCancel(fighter, input);
  }
  integrate(fighter);
  applyKnockback(fighter);
  updateMovementAction(fighter);
  fighter.previousInput = { ...input };
}

/** Runs one fight tick: movement, attacks, separation, hits, then the round-end check. */
function stepFight(state: MatchState, inputs: [InputFrame, InputFrame]): void {
  for (const side of [0, 1] as const) stepFighter(state, side, inputs[side] ?? NO_INPUT);
  separateFighters(state.fighters);
  updateFacing(state.fighters);
  resetStaleCombos(state.fighters);
  resolveHits(state);
  pruneTelegraphs(state);
  checkRoundEnd(state);
}

/** Advances one tick according to the phase. Input state is never mutated. */
export function stepMatch(state: MatchState, inputs: [InputFrame, InputFrame]): MatchState {
  const next = cloneMatch(state);
  next.tick += 1;
  if (next.phase === 'intro') advanceIntro(next);
  else if (next.phase === 'fight') stepFight(next, inputs);
  else if (next.phase === 'roundEnd') advanceRoundEnd(next);
  return next;
}
