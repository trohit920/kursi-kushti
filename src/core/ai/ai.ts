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
  PERCENT_SCALE,
  SPECIAL_MAX,
  SUPER_MAX,
} from '../constants';
import { getFighterDef } from '../data/fighters';
import { getMove } from '../data/moves';
import { randomInt } from '../rng';
import { createTelegraph, zoneContains } from '../telegraphs';
import {
  type AttackButton,
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
  type Telegraph,
} from '../types';
import type { DifficultyParams } from './difficulty';
import { type AiReaction, planReaction, reactionInput } from './reaction';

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
  };
}

/** Builds a walking plan toward (direction 1 = right) or away from the given side. */
function walkPlan(goRight: boolean): InputFrame {
  return { ...NO_INPUT, right: goRight, left: !goRight };
}

/** Returns the opponent's side index. */
function otherSide(self: 0 | 1): 0 | 1 {
  return self === 0 ? 1 : 0;
}

/** True when the foe is in a normal attack that could reach this fighter and has not yet finished. */
function isThreatened(me: FighterState, foe: FighterState): boolean {
  const attack = foe.attack;
  if (attack === null || !me.grounded) return false;
  const move = getMove(attack.moveId);
  const live = attack.frame < move.startup + move.active;
  return live && move.zone === null && Math.abs(foe.x - me.x) < move.reach + FIGHTER_HALF_WIDTH;
}

/** Picks the zone move to fire now: the super when ready and covering the foe, else the special. */
function readyZoneMove(state: MatchState, self: 0 | 1): 'special' | 'super' | null {
  const me = state.fighters[self];
  const foe = state.fighters[otherSide(self)];
  if (!canAct(me) || !me.grounded) return null;
  const def = getFighterDef(me.id);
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
function pickSequence(fighter: FighterState, roll: number): AttackButton[] {
  const combos = getFighterDef(fighter.id).combos;
  return [...(combos[roll % combos.length]?.sequence ?? ['punch'])];
}

/** Draws a percentage roll and returns the value with the threaded generator state. */
function rollPercent(rngState: number): { value: number; state: number } {
  return randomInt(rngState, PERCENT_SCALE);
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
  const base = {
    ...memory,
    rngState: meterDraw.state,
    nextDecisionTick: state.tick + params.decisionIntervalTicks,
  };
  const zoneMove = readyZoneMove(state, self);
  if (zoneMove !== null && meterDraw.value < params.meterPct) {
    const plan = { ...NO_INPUT, special: zoneMove === 'special', super: zoneMove === 'super' };
    return { ...base, plan };
  }
  if (isThreatened(me, foe) && guardDraw.value < params.blockPct) {
    return { ...base, plan: { ...NO_INPUT, parry: true } };
  }
  const towardRight = foe.x > me.x;
  if (Math.abs(foe.x - me.x) > getMove('punch').reach)
    return { ...base, plan: walkPlan(towardRight) };
  if (attackDraw.value >= params.attackPct) return { ...base, plan: walkPlan(!towardRight) };
  if (comboDraw.value < params.comboPct) {
    const combo = pickSequence(me, comboDraw.value);
    return { ...base, plan: { ...NO_INPUT }, combo, comboStartTick: state.tick };
  }
  return { ...base, plan: { ...NO_INPUT, punch: true } };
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
  return { ...memory, rngState: draw.state, reaction: planReaction(state, me, warning, answered) };
}

/** Decides the input for fighter `self` this tick without mutating state or memory. */
export function decideAi(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  memory: AiMemory,
): AiDecision {
  if (state.phase !== 'fight') return { input: { ...NO_INPUT }, memory };
  const due = state.tick >= memory.nextDecisionTick;
  let next = due ? senseWarning(state, self, params, memory) : memory;
  if (due && next.combo === null) next = replan(state, self, params, next);
  const previous = state.fighters[self].previousInput;
  const dodge = reactionInput(state, next.reaction);
  if (dodge !== null) return { input: dodge, memory: next };
  const { plan, memory: advanced } = withCombo(state, self, next);
  return { input: releaseHeldButtons(plan, previous), memory: advanced };
}
