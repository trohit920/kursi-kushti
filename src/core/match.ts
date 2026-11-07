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
import { MAX_ROUNDS_SINGLE_FALL, MODE_TICK_LIMIT, ROUND_TICKS, START_X } from './constants';
import { getFighterDef } from './data/fighters';
import { updateParry } from './guard';
import { rechargedSpecial } from './meters';
import {
  countRisePresses,
  createLastManRules,
  settleLastMan,
  stepDownedFighter,
  wakeupHitAdjust,
} from './modes/lastMan';
import type { MatchRules, RulesKind } from './modes/modeTypes';
import { createNoMansRules, stepNoMans } from './modes/noMans';
import {
  breakTables,
  createTlcRules,
  itemHitAdjust,
  stepTlcFloor,
  wearHeldItems,
} from './modes/tlc';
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
  /** Which rules to run; absent or null means classic. */
  rules?: RulesKind | null;
}

/** The starting state of a set of rules. */
function createRules(kind: RulesKind): MatchRules {
  if (kind === 'lastman') return createLastManRules();
  if (kind === 'nomans') return createNoMansRules();
  return kind === 'tlc' ? createTlcRules() : { kind };
}

/** The definitions a config asks for: the ones it carries, else the roster's for its ids. */
function resolveDefs(config: MatchConfig): [FighterDef, FighterDef] {
  return config.defs ?? [getFighterDef(config.fighterIds[0]), getFighterDef(config.fighterIds[1])];
}

/** Creates a fresh match in the intro phase. */
export function createMatch(config: MatchConfig): MatchState {
  const defs = resolveDefs(config);
  const first = createFighter(defs[0], START_X[0], 1);
  const rules = createRules(config.rules ?? 'classic');
  const isClassic = rules.kind === 'classic';
  const maxRounds = isClassic ? config.maxRounds : MAX_ROUNDS_SINGLE_FALL;
  return {
    ...(maxRounds == null ? {} : { maxRounds }),
    rules,
    tick: 0,
    seed: config.seed,
    rngState: config.seed >>> 0,
    phase: 'intro',
    phaseTicks: 0,
    round: 1,
    roundTicksLeft: isClassic ? ROUND_TICKS : MODE_TICK_LIMIT,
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
    attackBuffer: fighter.attackBuffer === null ? null : { ...fighter.attackBuffer },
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

/** One fighter's tick: a fighter on the floor only slides and lands. */
function stepSeat(state: MatchState, side: 0 | 1, input: InputFrame, foe: FloorPoint): void {
  const fighter = state.fighters[side];
  if (fighter.action === 'ko') stepDownedFighter(state, side, input);
  else stepFighter(state, side, input, foe);
}

/**
 * Runs one fight tick: movement, attacks, separation, the mode's floor, hits, then the round-end check.
 * A fighter is on the floor mid-fight only in Last Man Standing; nobody collides with one until it is up.
 */
function stepFight(state: MatchState, inputs: [InputFrame, InputFrame]): void {
  const [first, second] = state.fighters;
  const firstAt: FloorPoint = { x: first.x, z: first.z };
  const secondAt: FloorPoint = { x: second.x, z: second.z };
  const firstInput = inputs[0] ?? NO_INPUT;
  const secondInput = inputs[1] ?? NO_INPUT;
  if (state.rules.kind === 'lastman') countRisePresses(state, [firstInput, secondInput]);
  stepSeat(state, 0, firstInput, secondAt);
  stepSeat(state, 1, secondInput, firstAt);
  if (first.action !== 'ko' && second.action !== 'ko') separateFighters(state.fighters);
  updateLockOn(state.fighters);
  resetStaleCombos(state.fighters);
  stepNoMans(state);
  stepTlcFloor(state);
  const lastMan = state.rules.kind === 'lastman';
  const hits = resolveHits(state, lastMan ? wakeupHitAdjust(state) : itemHitAdjust(state));
  wearHeldItems(state, hits);
  breakTables(state);
  pruneTelegraphs(state);
  if (lastMan) settleLastMan(state);
  else checkRoundEnd(state);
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
