/**
 * Seeded rule-based AI. It re-plans every decision interval (approach, attack or retreat) and
 * replays the plan between decisions, releasing attack buttons after one tick so each press is a
 * rising edge. All randomness comes from the memory's own generator state.
 */

import { getMove } from '../data/moves';
import { randomInt } from '../rng';
import { type InputFrame, type MatchState, NO_INPUT } from '../types';
import type { DifficultyParams } from './difficulty';

/** Number of percentile buckets used for percentage rolls. */
const PERCENT_SCALE = 100;

/** AI state carried between ticks: generator state, next planning tick and the current plan. */
export interface AiMemory {
  rngState: number;
  nextDecisionTick: number;
  plan: InputFrame;
}

/** Result of one AI call: the input to play this tick and the updated memory. */
export interface AiDecision {
  input: InputFrame;
  memory: AiMemory;
}

/** Creates fresh AI memory that plans on the first fight tick. */
export function createAiMemory(seed: number): AiMemory {
  return { rngState: seed >>> 0, nextDecisionTick: 0, plan: { ...NO_INPUT } };
}

/** Builds a walking plan toward (direction 1 = right) or away from the given side. */
function walkPlan(goRight: boolean): InputFrame {
  return { ...NO_INPUT, right: goRight, left: !goRight };
}

/** Picks a new plan from the distance to the opponent and two percentage rolls. */
function choosePlan(
  distance: number,
  towardRight: boolean,
  params: DifficultyParams,
  attackRoll: number,
  comboRoll: number,
): InputFrame {
  if (distance > getMove('punch').reach) return walkPlan(towardRight);
  if (attackRoll >= params.attackPct) return walkPlan(!towardRight);
  const heavy = comboRoll < params.comboPct;
  return { ...NO_INPUT, punch: !heavy, kick: heavy };
}

/** Clears any attack button that was already held last tick, so the next press is a new edge. */
function releaseHeldAttacks(plan: InputFrame, previous: InputFrame): InputFrame {
  return {
    ...plan,
    punch: plan.punch && !previous.punch,
    kick: plan.kick && !previous.kick,
  };
}

/** Plans a new behaviour, drawing two percentage rolls from the memory's generator. */
function replan(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  memory: AiMemory,
): AiMemory {
  const me = state.fighters[self];
  const foe = state.fighters[self === 0 ? 1 : 0];
  const attackDraw = randomInt(memory.rngState, PERCENT_SCALE);
  const comboDraw = randomInt(attackDraw.state, PERCENT_SCALE);
  const plan = choosePlan(
    Math.abs(foe.x - me.x),
    foe.x > me.x,
    params,
    attackDraw.value,
    comboDraw.value,
  );
  return {
    rngState: comboDraw.state,
    nextDecisionTick: state.tick + params.decisionIntervalTicks,
    plan,
  };
}

/** Decides the input for fighter `self` this tick without mutating state or memory. */
export function decideAi(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  memory: AiMemory,
): AiDecision {
  if (state.phase !== 'fight') return { input: { ...NO_INPUT }, memory };
  const next = state.tick >= memory.nextDecisionTick ? replan(state, self, params, memory) : memory;
  const input = releaseHeldAttacks(next.plan, state.fighters[self].previousInput);
  return { input, memory: next };
}
