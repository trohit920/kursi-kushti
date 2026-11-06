/**
 * No Man Standing: one fall on a safe floor that shrinks toward the centre in steps over 90 seconds,
 * each step shown a few seconds ahead. Outside the line a fighter loses health every tick and is never
 * pushed. A double KO is a draw with its own title. The drain skips passives, as nobody dealt it.
 */

import { ARENA_DEPTH, ARENA_WIDTH } from '../constants';
import { truncDiv } from '../geometry';
import type { MatchState } from '../types';
import type { FloorRect, NoMansRules } from './modeTypes';

/** Shrink steps from the whole floor to the smallest. */
export const NOMANS_STEPS = 6;
/** Ticks between steps: 15 seconds, so six steps take 90. */
export const NOMANS_STEP_TICKS = 900;
/** Ticks a step is shown before it happens: 4 seconds. */
export const NOMANS_WARNING_TICKS = 240;
/** Width of the smallest floor, in world units: room to circle and throw a kick. */
export const NOMANS_MIN_WIDTH = 560;
/** Depth of the smallest floor, in world units. */
export const NOMANS_MIN_DEPTH = 340;
/** Health lost per tick outside the line. */
export const NOMANS_DAMAGE_PER_TICK = 2;

const BOTH_SIDES = 2;

/** The safe floor after a number of steps; the margin grows evenly on each axis, in whole units. */
export function safeRectAt(step: number): FloorRect {
  const marginX = truncDiv(step * (ARENA_WIDTH - NOMANS_MIN_WIDTH), BOTH_SIDES * NOMANS_STEPS);
  const marginZ = truncDiv(step * (ARENA_DEPTH - NOMANS_MIN_DEPTH), BOTH_SIDES * NOMANS_STEPS);
  return {
    minX: marginX,
    maxX: ARENA_WIDTH - marginX,
    minZ: marginZ,
    maxZ: ARENA_DEPTH - marginZ,
  };
}

/** Rules of a fresh No Man Standing match. */
export function createNoMansRules(): NoMansRules {
  return {
    kind: 'nomans',
    step: 0,
    ticksToStep: NOMANS_STEP_TICKS,
    safe: safeRectAt(0),
    warning: null,
  };
}

/** True when a floor point lies outside a rectangle. */
export function isOutside(rect: FloorRect, x: number, z: number): boolean {
  return x < rect.minX || x > rect.maxX || z < rect.minZ || z > rect.maxZ;
}

/** Runs the shrink clock one tick, posting the warning and then the step. */
function advanceShrink(state: MatchState, rules: NoMansRules): NoMansRules {
  if (rules.step >= NOMANS_STEPS) return rules;
  const ticksToStep = rules.ticksToStep - 1;
  const coming = rules.step + 1;
  if (ticksToStep === 0) {
    state.events.push({ type: 'floorShrink', step: coming });
    return {
      ...rules,
      step: coming,
      ticksToStep: coming < NOMANS_STEPS ? NOMANS_STEP_TICKS : 0,
      safe: safeRectAt(coming),
      warning: null,
    };
  }
  if (ticksToStep === NOMANS_WARNING_TICKS) {
    state.events.push({ type: 'floorWarning', step: coming });
    return { ...rules, ticksToStep, warning: safeRectAt(coming) };
  }
  return { ...rules, ticksToStep };
}

/** Moves the floor on and drains everyone outside it, both at once so no seat goes first. */
export function stepNoMans(state: MatchState): void {
  if (state.rules.kind !== 'nomans') return;
  const rules = advanceShrink(state, state.rules);
  state.rules = rules;
  for (const fighter of state.fighters) {
    if (isOutside(rules.safe, fighter.x, fighter.z)) {
      fighter.health = Math.max(0, fighter.health - NOMANS_DAMAGE_PER_TICK);
    }
  }
}

/** True when a No Man Standing fight has left both fighters flat. */
export function isNoManStanding(state: MatchState): boolean {
  return state.rules.kind === 'nomans' && state.fighters.every((fighter) => fighter.health <= 0);
}
