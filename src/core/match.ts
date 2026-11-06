/**
 * Match creation and the per-tick step orchestrator. stepMatch copies the state, runs the
 * physics helpers in order, and returns the new state without touching its input.
 */

import {
  advanceAttack,
  applyKnockback,
  canAct,
  resolveHits,
  startAttack,
  tickActionTimers,
} from './attacks';
import { MAX_HEALTH, START_X, TICKS_PER_SECOND } from './constants';
import {
  applyJumpInput,
  applyWalkInput,
  integrate,
  separateFighters,
  updateFacing,
  updateMovementAction,
} from './physics';
import { type FighterState, type InputFrame, type MatchState, NO_INPUT } from './types';

/** Seconds in a round, until Task 4 introduces real round timing. */
const ROUND_SECONDS = 60;

/** Match setup: fighter ids and the seed for the random generator. */
export interface MatchConfig {
  fighterIds: [string, string];
  seed: number;
}

/** Builds a fighter standing at x, facing the given direction. */
function createFighter(id: string, x: number, facing: 1 | -1): FighterState {
  return {
    id,
    x,
    y: 0,
    velocityX: 0,
    velocityY: 0,
    knockbackX: 0,
    facing,
    grounded: true,
    health: MAX_HEALTH,
    maxHealth: MAX_HEALTH,
    action: 'idle',
    actionTicks: 0,
    attack: null,
    previousInput: { ...NO_INPUT },
  };
}

/** Creates a fresh match in the fight phase (Task 4 adds the intro). */
export function createMatch(config: MatchConfig): MatchState {
  return {
    tick: 0,
    seed: config.seed,
    rngState: config.seed >>> 0,
    phase: 'fight',
    phaseTicks: 0,
    round: 1,
    roundTicksLeft: ROUND_SECONDS * TICKS_PER_SECOND,
    roundWins: [0, 0],
    winner: null,
    isDraw: false,
    fighters: [
      createFighter(config.fighterIds[0], START_X[0], 1),
      createFighter(config.fighterIds[1], START_X[1], -1),
    ],
    events: [],
  };
}

/** Copies a fighter, including nested input and attack data. */
function cloneFighter(fighter: FighterState): FighterState {
  return {
    ...fighter,
    previousInput: { ...fighter.previousInput },
    attack: fighter.attack === null ? null : { ...fighter.attack },
  };
}

/** Copies a match so the step can mutate freely; events start empty each step. */
function cloneMatch(state: MatchState): MatchState {
  return {
    ...state,
    roundWins: [state.roundWins[0], state.roundWins[1]],
    fighters: [cloneFighter(state.fighters[0]), cloneFighter(state.fighters[1])],
    events: [],
  };
}

/** Runs one fighter's timers, input handling and movement for the tick. */
function stepFighter(fighter: FighterState, input: InputFrame): void {
  tickActionTimers(fighter);
  advanceAttack(fighter);
  if (canAct(fighter)) {
    applyWalkInput(fighter, input);
    applyJumpInput(fighter, input);
    startAttack(fighter, input);
  } else {
    fighter.velocityX = 0;
  }
  integrate(fighter);
  applyKnockback(fighter);
  updateMovementAction(fighter);
  fighter.previousInput = { ...input };
}

/** Advances one tick: movement, attacks, separation and hits. Input state is never mutated. */
export function stepMatch(state: MatchState, inputs: [InputFrame, InputFrame]): MatchState {
  const next = cloneMatch(state);
  next.tick += 1;
  next.fighters.forEach((fighter, index) => {
    stepFighter(fighter, inputs[index] ?? NO_INPUT);
  });
  separateFighters(next.fighters);
  updateFacing(next.fighters);
  resolveHits(next);
  return next;
}
