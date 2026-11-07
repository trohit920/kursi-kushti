/**
 * Seeded rule-based AI that plays the full kit. It re-plans every decision interval (meter moves,
 * guarding, approach, attack or retreat), reacts to ground warnings that cover it, and follows a
 * signature sequence through until its finisher. All randomness comes from the memory's own
 * generator state, so the same seed and state always give the same inputs.
 */

import { canAct } from '../attacks';
import {
  CHAIN_LENGTH,
  FIGHTER_HALF_WIDTH,
  HIT_HALF_DEPTH,
  PERCENT_SCALE,
  SPECIAL_MAX,
  SUPER_MAX,
} from '../constants';
import { getMove } from '../data/moves';
import { boxHitsCircle, type FloorBox } from '../geometry';
import { randomInt } from '../rng';
import { createTelegraph, zoneContains } from '../telegraphs';
import {
  type AttackButton,
  type FighterDef,
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
  type Telegraph,
} from '../types';
import type { DifficultyParams } from './difficulty';
import { heldReachBonus, hoverInput, keepOnFloor, mashInput, modeGoalInput } from './modeGoals';
import {
  approachInput,
  centerInput,
  driftApproachInput,
  isAtWall,
  retreatInput,
  strafeInput,
} from './movement';
import { type AiReaction, planReaction, reactionInput } from './reaction';

/** Ticks standing on a wall after which the AI walks back to the middle instead of fighting on. */
const WALL_PATIENCE_TICKS = 60;

/** AI state carried between ticks: generator, next planning tick, current plan and open follow-ups. */
export interface AiMemory {
  rngState: number;
  nextDecisionTick: number;
  plan: InputFrame;
  /** The last ground warning the AI decided how to answer, so it is only judged once. */
  reaction: AiReaction | null;
  /** Buttons of the signature sequence being played out, or null when no sequence is open. */
  combo: AttackButton[] | null;
  /** Match tick on which the open sequence began. */
  comboStartTick: number;
  /** Consecutive ticks this fighter has stood on a wall; reset the moment it steps off. */
  wallTicks: number;
  /** First match tick on which the planned attack, meter or parry button may be pressed. */
  actFromTick: number;
}

/** Result of one AI call: the input to play this tick and the updated memory. */
export interface AiDecision {
  input: InputFrame;
  memory: AiMemory;
}

/** Creates fresh AI memory that plans on the first fight tick. */
export function createAiMemory(seed: number): AiMemory {
  return {
    rngState: seed >>> 0,
    nextDecisionTick: 0,
    plan: { ...NO_INPUT },
    reaction: null,
    combo: null,
    comboStartTick: 0,
    wallTicks: 0,
    actFromTick: 0,
  };
}

/** Returns the opponent's side index. */
function otherSide(self: 0 | 1): 0 | 1 {
  return self === 0 ? 1 : 0;
}

/** True when the foe is in a normal attack whose fixed box covers this fighter and is not yet over. */
function isThreatened(me: FighterState, foe: FighterState): boolean {
  const attack = foe.attack;
  if (attack === null || !me.grounded) return false;
  const move = getMove(attack.moveId);
  if (attack.frame >= move.startup + move.active || move.zone !== null) return false;
  const box: FloorBox = {
    originX: foe.x,
    originZ: foe.z,
    dirX: attack.dirX,
    dirZ: attack.dirZ,
    near: 0,
    far: move.reach,
    halfDepth: HIT_HALF_DEPTH,
  };
  return boxHitsCircle(box, me.x, me.z, FIGHTER_HALF_WIDTH);
}

/** True when the foe is within punch reach on the floor, measured between the two centres. */
function inPunchRange(me: FighterState, foe: FighterState, reachBonus: number): boolean {
  const reach = getMove('punch').reach + reachBonus;
  return (foe.x - me.x) ** 2 + (foe.z - me.z) ** 2 <= reach * reach;
}

/** Picks the zone move to fire now: the super when ready and covering the foe, else the special. */
function readyZoneMove(state: MatchState, self: 0 | 1): 'special' | 'super' | null {
  const me = state.fighters[self];
  const foe = state.fighters[otherSide(self)];
  if (!canAct(me) || !me.grounded) return null;
  const def = state.defs[self];
  const covers = (moveId: string): boolean => {
    const telegraph = createTelegraph(self, me, getMove(moveId), state.tick);
    return telegraph !== null && zoneContains(telegraph, foe);
  };
  if (me.super >= SUPER_MAX && covers(def.superMoveId)) return 'super';
  if (me.special >= SPECIAL_MAX && covers(def.specialMoveId)) return 'special';
  return null;
}

/** Releases attack and zone buttons that were already held last tick so each press is a new edge. */
function releaseHeldButtons(plan: InputFrame, previous: InputFrame): InputFrame {
  return {
    ...plan,
    punch: plan.punch && !previous.punch,
    kick: plan.kick && !previous.kick,
    special: plan.special && !previous.special,
    super: plan.super && !previous.super,
  };
}

/** Picks the signature sequence a roll selects for the fighter. */
function pickSequence(def: FighterDef, roll: number): AttackButton[] {
  const combos = def.combos;
  return [...(combos[roll % combos.length]?.sequence ?? ['punch'])];
}

/** Draws a percentage roll and returns the value with the threaded generator state. */
function rollPercent(rngState: number): { value: number; state: number } {
  return randomInt(rngState, PERCENT_SCALE);
}

/**
 * Chooses how to move this interval, or null when the AI is in range and ready to attack. Out of
 * range it closes along the line to the foe, drifting sideways when it strafes; in range a strafe
 * circles the foe and a held-back roll retreats.
 */
function positioningPlan(
  me: FighterState,
  foe: FighterState,
  strafing: boolean,
  sideRoll: number,
  holdsBack: boolean,
  reachBonus: number,
): InputFrame | null {
  if (!inPunchRange(me, foe, reachBonus)) {
    return strafing ? driftApproachInput(me, foe, sideRoll) : approachInput(me, foe);
  }
  if (strafing) return strafeInput(me, foe, sideRoll);
  return holdsBack ? retreatInput(me, foe, sideRoll) : null;
}

/**
 * Makes a fresh attack, meter or guard plan wait the tier's reaction time before its button goes
 * down, and leaves the tier's pause before the next decision, so a slow tier never answers on the
 * first tick it could and does not chain attacks back to back.
 */
function slowed(state: MatchState, params: DifficultyParams, planned: AiMemory): AiMemory {
  return {
    ...planned,
    actFromTick: state.tick + params.reactionTicks,
    nextDecisionTick: planned.nextDecisionTick + params.pauseTicks,
  };
}

/** A tier that rests between attacks throws one press per decision, then lets go of the buttons. */
function restAfterPress(params: DifficultyParams, memory: AiMemory, input: InputFrame): AiMemory {
  const pressed = input.punch || input.kick || input.special || input.super;
  if (params.pauseTicks === 0 || memory.combo !== null || !pressed) return memory;
  return {
    ...memory,
    plan: { ...memory.plan, punch: false, kick: false, special: false, super: false },
  };
}

/** Holds back the buttons of a plan that is still inside its reaction time. */
function maskBeforeAct(state: MatchState, memory: AiMemory, plan: InputFrame): InputFrame {
  if (state.tick >= memory.actFromTick) return plan;
  return { ...plan, punch: false, kick: false, special: false, super: false, parry: false };
}

/** Plans a new behaviour, drawing its percentage rolls from the memory's generator. */
function replan(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  memory: AiMemory,
): AiMemory {
  const me = state.fighters[self];
  const foe = state.fighters[otherSide(self)];
  const attackDraw = rollPercent(memory.rngState);
  const comboDraw = rollPercent(attackDraw.state);
  const guardDraw = rollPercent(comboDraw.state);
  const meterDraw = rollPercent(guardDraw.state);
  const strafeDraw = rollPercent(meterDraw.state);
  const sideDraw = rollPercent(strafeDraw.state);
  const base = {
    ...memory,
    rngState: sideDraw.state,
    nextDecisionTick: state.tick + params.decisionIntervalTicks,
  };
  const zoneMove = readyZoneMove(state, self);
  if (zoneMove !== null && meterDraw.value < params.meterPct) {
    const plan = { ...NO_INPUT, special: zoneMove === 'special', super: zoneMove === 'super' };
    return slowed(state, params, { ...base, plan });
  }
  if (isThreatened(me, foe) && guardDraw.value < params.blockPct) {
    return slowed(state, params, { ...base, plan: { ...NO_INPUT, parry: true } });
  }
  const goal = modeGoalInput(state, self, params, sideDraw.value);
  if (goal !== null) return { ...base, plan: goal };
  if (memory.wallTicks >= WALL_PATIENCE_TICKS) return { ...base, plan: centerInput(me) };
  const strafing = strafeDraw.value < params.strafePct;
  const moving = positioningPlan(
    me,
    foe,
    strafing,
    sideDraw.value,
    attackDraw.value >= params.attackPct,
    heldReachBonus(state, self),
  );
  if (moving !== null) return { ...base, plan: moving };
  if (comboDraw.value < params.comboPct) {
    const combo = pickSequence(state.defs[self], comboDraw.value);
    const started = slowed(state, params, { ...base, plan: { ...NO_INPUT }, combo });
    return { ...started, comboStartTick: started.actFromTick };
  }
  return slowed(state, params, { ...base, plan: { ...NO_INPUT, punch: true } });
}

/** Chooses the button that continues an open sequence now, and whether the sequence is still open. */
function stepCombo(
  state: MatchState,
  self: 0 | 1,
  combo: AttackButton[],
  startTick: number,
): { combo: AttackButton[] | null; button: AttackButton | null } {
  const me = state.fighters[self];
  const done = me.chain.length;
  if (done >= CHAIN_LENGTH) return { combo: null, button: null };
  if (state.tick < startTick) return { combo, button: null };
  if (state.tick === startTick) return { combo, button: combo[0] ?? null };
  if (done === 0 && me.attack === null) return { combo: null, button: null };
  const attack = me.attack;
  const windowOpen = attack === null;
  const cancelable = attack?.connected === true && attack.frame >= getMove(attack.moveId).startup;
  return { combo, button: windowOpen || cancelable ? (combo[done] ?? null) : null };
}

/** Applies an open sequence to the plan: the sequence owns the attack buttons while it runs. */
function withCombo(
  state: MatchState,
  self: 0 | 1,
  memory: AiMemory,
): { plan: InputFrame; memory: AiMemory } {
  if (memory.combo === null) return { plan: memory.plan, memory };
  const step = stepCombo(state, self, memory.combo, memory.comboStartTick);
  const plan = { ...memory.plan, punch: false, kick: false };
  if (step.button !== null) plan[step.button] = true;
  return { plan, memory: { ...memory, combo: step.combo } };
}

/** Rolls how to answer a newly seen covering warning, once per warning, at a decision tick. */
function senseWarning(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  memory: AiMemory,
): AiMemory {
  const me = state.fighters[self];
  const warning: Telegraph | undefined = state.telegraphs.find(
    (entry) =>
      entry.owner !== self &&
      entry.activeTick > state.tick &&
      entry.activeTick !== memory.reaction?.activeTick &&
      zoneContains(entry, me),
  );
  if (warning === undefined || !canAct(me)) return memory;
  const draw = rollPercent(memory.rngState);
  const answered = draw.value < params.dodgePct;
  return {
    ...memory,
    rngState: draw.state,
    reaction: planReaction(state, me, warning, answered, state.defs[self].walkSpeed),
  };
}

/** Decides the input for fighter `self` this tick without mutating state or memory. */
export function decideAi(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  memory: AiMemory,
): AiDecision {
  if (state.phase !== 'fight')
    return { input: { ...NO_INPUT }, memory: { ...memory, wallTicks: 0 } };
  const me = state.fighters[self];
  if (me.action === 'ko') {
    return { input: mashInput(state, params), memory: { ...memory, combo: null } };
  }
  const foe = state.fighters[otherSide(self)];
  if (foe.action === 'ko')
    return { input: hoverInput(me, foe), memory: { ...memory, combo: null } };
  const wallTicks = isAtWall(state.fighters[self]) ? memory.wallTicks + 1 : 0;
  const due = state.tick >= memory.nextDecisionTick;
  let next = due
    ? senseWarning(state, self, params, { ...memory, wallTicks })
    : { ...memory, wallTicks };
  if (due && next.combo === null) next = replan(state, self, params, next);
  const previous = state.fighters[self].previousInput;
  const dodge = reactionInput(state, next.reaction);
  if (dodge !== null) return { input: dodge, memory: next };
  const { plan, memory: advanced } = withCombo(state, self, next);
  const input = releaseHeldButtons(maskBeforeAct(state, advanced, plan), previous);
  return {
    input: keepOnFloor(state, self, params, input),
    memory: restAfterPress(params, advanced, input),
  };
}
