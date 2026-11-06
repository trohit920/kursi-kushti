/**
 * What the AI does about each mode's rules: mashes up from a count, waits over a downed foe, walks
 * back onto the safe floor, keeps its feet inside the line, and goes for items. Each rule asks only
 * for a roll it is given, so classic matches, which never reach here with work to do, draw nothing.
 */

import { canAct } from '../attacks';
import { WALK_SPEED } from '../constants';
import type { FloorItem, FloorRect } from '../modes/modeTypes';
import { isOutside } from '../modes/noMans';
import { LADDER_REACH_BONUS } from '../modes/tlc';
import { type FighterState, type InputFrame, type MatchState, NO_INPUT } from '../types';
import type { DifficultyParams } from './difficulty';
import { approachInput } from './movement';

/** How near the AI stands over a downed foe, in world units, ready for when it gets up. */
const HOVER_DISTANCE = 190;
/** How far inside the line the AI aims when walking back, in world units. */
const SAFE_INSET = 70;
const EDGE_MARGIN_STEPS = 3;
/** How far ahead of the line the AI stops walking toward it, in world units. */
const EDGE_MARGIN = EDGE_MARGIN_STEPS * WALK_SPEED;
/** Tiers heeding the warning this much also refuse to chase a foe out over the line. */
const KEEP_INSIDE_MIN_PCT = 50;
/** An item nearer than this is worth grabbing even with the foe in reach, in world units. */
const ITEM_ALWAYS_WORTH = 200;
/** Foe closer than this makes a far item not worth the walk, in world units. */
const FOE_TOO_CLOSE = 140;

/** A fresh press at the tier's mashing rate. */
export function mashInput(state: MatchState, params: DifficultyParams): InputFrame {
  return { ...NO_INPUT, punch: state.tick % params.mashIntervalTicks === 0 };
}

/** Walks up to a downed foe and waits; no blow can land until it rises. */
export function hoverInput(me: FighterState, foe: FighterState): InputFrame {
  const near = (foe.x - me.x) ** 2 + (foe.z - me.z) ** 2 <= HOVER_DISTANCE ** 2;
  return near ? { ...NO_INPUT } : approachInput(me, foe);
}

/** The floor the AI should stand on: what the coming step leaves, or else the floor as it is. */
function targetFloor(state: MatchState): FloorRect | null {
  if (state.rules.kind !== 'nomans') return null;
  return state.rules.warning ?? state.rules.safe;
}

/** A walk from a position to the nearest point well inside a rectangle. */
function walkOnto(me: FighterState, rect: FloorRect): InputFrame {
  const inset = (low: number, high: number, value: number): number =>
    Math.min(high - SAFE_INSET, Math.max(low + SAFE_INSET, value));
  const x = inset(rect.minX, rect.maxX, me.x);
  const z = inset(rect.minZ, rect.maxZ, me.z);
  return approachInput(me, { ...me, x, z });
}

/** The walk back to safe ground: always when already outside, by the tier's roll when only warned. */
function safeFloorGoal(
  state: MatchState,
  me: FighterState,
  params: DifficultyParams,
  roll: number,
): InputFrame | null {
  if (state.rules.kind !== 'nomans') return null;
  if (isOutside(state.rules.safe, me.x, me.z)) return walkOnto(me, state.rules.safe);
  const { warning } = state.rules;
  if (warning === null || !isOutside(warning, me.x, me.z)) return null;
  return roll < params.safeHeedPct ? walkOnto(me, warning) : null;
}

/** The nearest item that can be carried, or null. */
function nearestCarriable(state: MatchState, me: FighterState): FloorItem | null {
  if (state.rules.kind !== 'tlc') return null;
  let best: FloorItem | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of state.rules.items) {
    if (item.kind === 'table') continue;
    const distance = (item.x - me.x) ** 2 + (item.z - me.z) ** 2;
    if (distance < bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best;
}

/** The walk to an item, when the hands are free, the tier's roll says so and the foe allows it. */
function itemGoal(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  roll: number,
): InputFrame | null {
  if (state.rules.kind !== 'tlc' || state.rules.held[self] !== null) return null;
  if (roll >= params.itemGreedPct) return null;
  const me = state.fighters[self];
  const foe = state.fighters[self === 0 ? 1 : 0];
  const item = nearestCarriable(state, me);
  if (item === null || !canAct(me)) return null;
  const itemDistance = (item.x - me.x) ** 2 + (item.z - me.z) ** 2;
  const foeDistance = (foe.x - me.x) ** 2 + (foe.z - me.z) ** 2;
  if (foeDistance < FOE_TOO_CLOSE ** 2 && itemDistance > ITEM_ALWAYS_WORTH ** 2) return null;
  return approachInput(me, { ...me, x: item.x, z: item.z });
}

/** The walk a mode's rules call for at this decision, or null to fight on as normal. */
export function modeGoalInput(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  roll: number,
): InputFrame | null {
  return (
    safeFloorGoal(state, state.fighters[self], params, roll) ?? itemGoal(state, self, params, roll)
  );
}

/** Stops a careful AI's feet at the line rather than following a foe over it. */
export function keepOnFloor(
  state: MatchState,
  self: 0 | 1,
  params: DifficultyParams,
  input: InputFrame,
): InputFrame {
  const rect = targetFloor(state);
  if (rect === null || params.safeHeedPct < KEEP_INSIDE_MIN_PCT) return input;
  const { x, z } = state.fighters[self];
  return {
    ...input,
    left: input.left && x - EDGE_MARGIN >= rect.minX,
    right: input.right && x + EDGE_MARGIN <= rect.maxX,
    up: input.up && z - EDGE_MARGIN >= rect.minZ,
    down: input.down && z + EDGE_MARGIN <= rect.maxZ,
  };
}

/** Extra reach of the ladder in the AI's hand, for judging its range. */
export function heldReachBonus(state: MatchState, self: 0 | 1): number {
  if (state.rules.kind !== 'tlc') return 0;
  return state.rules.held[self]?.kind === 'ladder' ? LADDER_REACH_BONUS : 0;
}
