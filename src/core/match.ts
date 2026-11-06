/**
 * Match creation and the per-tick step orchestrator. stepMatch copies the state, runs the
 * physics helpers in order, and returns the new state without touching its input.
 */

import {
  advanceAttack,
  canAct,
  chainCancel,
  rememberAttackPress,
  resolveHits,
  startAttack,
  tickActionTimers,
  tickAttackBuffer,
  tryStartZoneMove,
} from './attacks';
import { resetStaleCombos, tickChainWindow } from './combos';
import { ROUND_TICKS, START_X } from './constants';
import { getFighterDef } from './data/fighters';
import { updateParry } from './guard';
import { rechargedSpecial } from './meters';
import { advancePassive } from './passives';
import {
  applyJumpInput,
  applyKnockback,
  applyWalkInput,
  type FloorPoint,
  integrate,
  separateFighters,
  stopWalking,
  updateLockOn,
  updateMovementAction,
} from './physics';
import { advanceIntro, advanceRoundEnd, checkRoundEnd, createFighter, withCarried } from './rounds';
import { pruneTelegraphs } from './telegraphs';
import {
  type CarriedFighter,
  type FighterDef,
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from './types';

/**
 * Match setup: fighter ids, the seed for the random generator and, optionally, the resolved
 * definitions. Without definitions the ids are looked up in the roster; custom fighters pass theirs.
 */
export interface MatchConfig {
  fighterIds: [string, string];
  seed: number;
  defs?: [FighterDef, FighterDef];
  /** Rounds the match is limited to; absent or null keeps the normal best of three. */
  maxRounds?: number | null;
  /** What side 0 brings from the fight before; absent or null means fresh. */
  playerStart?: CarriedFighter | null;
}

/** The definitions a config asks for: the ones it carries, else the roster's for its ids. */
function resolveDefs(config: MatchConfig): [FighterDef, FighterDef] {
  return config.defs ?? [getFighterDef(config.fighterIds[0]), getFighterDef(config.fighterIds[1])];
}

/** Creates a fresh match in the intro phase. */
export function createMatch(config: MatchConfig): MatchState {
  const defs = resolveDefs(config);
  const first = createFighter(defs[0], START_X[0], 1);
  return {
    ...(config.maxRounds == null ? {} : { maxRounds: config.maxRounds }),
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
      config.playerStart == null ? first : withCarried(first, config.playerStart),
      createFighter(defs[1], START_X[1], -1),
    ],
    defs,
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

/**
 * Runs one fighter's timers, input handling and movement for the tick. `foe` is where the opponent
 * stood when the tick began, so an attack's aim never depends on which seat moved first.
 */
function stepFighter(state: MatchState, side: 0 | 1, input: InputFrame, foe: FloorPoint): void {
  const fighter = state.fighters[side];
  const def = state.defs[side];
  fighter.special = rechargedSpecial(fighter, def);
  advancePassive(state, side);
  tickActionTimers(fighter);
  tickChainWindow(fighter);
  tickAttackBuffer(fighter);
  advanceAttack(fighter);
  updateParry(fighter, input, def);
  if (canAct(fighter)) {
    applyWalkInput(fighter, input, def.walkSpeed);
    applyJumpInput(fighter, input);
    if (!tryStartZoneMove(state, side, input, foe)) startAttack(fighter, input, def, foe);
  } else {
    stopWalking(fighter);
    chainCancel(fighter, input, def, foe);
    rememberAttackPress(fighter, input);
  }
  integrate(fighter);
  applyKnockback(fighter);
  updateMovementAction(fighter);
  fighter.previousInput = { ...input };
}

/** Runs one fight tick: movement, attacks, separation, hits, then the round-end check. */
function stepFight(state: MatchState, inputs: [InputFrame, InputFrame]): void {
  const [first, second] = state.fighters;
  const firstAt: FloorPoint = { x: first.x, z: first.z };
  const secondAt: FloorPoint = { x: second.x, z: second.z };
  stepFighter(state, 0, inputs[0] ?? NO_INPUT, secondAt);
  stepFighter(state, 1, inputs[1] ?? NO_INPUT, firstAt);
  separateFighters(state.fighters);
  updateLockOn(state.fighters);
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
