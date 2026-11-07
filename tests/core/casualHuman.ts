/**
 * Test helper: a casual scripted player on side 0. It sees the foe 18 to 24 ticks late, drops about
 * 30% of its chain presses, rarely holds parry and never dodges a warning. Every draw comes from a
 * seeded generator, so a match with this player is as repeatable as one with the plain scripted human.
 */

import { SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { randomInt } from '../../src/core/rng';
import {
  type AttackButton,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';

/** Shortest reaction delay in ticks. */
const MIN_REACTION_TICKS = 18;
/** Number of whole-tick steps between the shortest and the longest reaction delay, plus one. */
const REACTION_SPREAD = 7;
/** Percent of chain presses the player fumbles. */
const MISS_PCT = 30;
/** Percent of foe attacks the player answers with a block. */
const BLOCK_PCT = 10;
/** Ticks the player holds a block once it decides to. */
const BLOCK_HOLD_TICKS = 30;
/** Percent scale for draws. */
const PERCENT = 100;
/** Distance in world units short of punch reach at which the player stops walking in. */
const CLOSE_ENOUGH = 20;
/** Offset on one axis, in world units, under which the player does not press that direction. */
const ALIGN = 12;

/** Distance in world units inside which the special-spamming variant fires a full meter. */
const METER_RANGE = 420;

/** How the casual player behaves beyond the defaults. */
export interface CasualOptions {
  /** When true the player fires the super, then the special, whenever a meter is full and the foe is near. */
  spamMeter: boolean;
}

/** The plain casual player: chain presses only. */
const PLAIN: CasualOptions = { spamMeter: false };

/** A player function: call it once per tick with the match state. */
export type CasualPlayer = (state: MatchState) => InputFrame;

/** Builds a casual player; the seed fixes every fumble, delay and block decision. */
export function createCasualHuman(seed: number, options: CasualOptions = PLAIN): CasualPlayer {
  let rng = seed >>> 0;
  const foeTrail: Array<{ x: number; z: number }> = [];
  let delay = MIN_REACTION_TICKS;
  let retryTick = 0;
  let blockFrom = 0;
  let blockUntil = 0;
  let lastFoeFrame = -1;

  const draw = (max: number): number => {
    const result = randomInt(rng, max);
    rng = result.state;
    return result.value;
  };

  return (state) => {
    const me = state.fighters[0];
    const foe = state.fighters[1];
    foeTrail.push({ x: foe.x, z: foe.z });
    const seen = foeTrail[Math.max(0, foeTrail.length - 1 - delay)] ?? foe;
    const foeFrame = foe.attack?.frame ?? -1;
    if (foeFrame === 0 && lastFoeFrame !== 0 && draw(PERCENT) < BLOCK_PCT) {
      blockFrom = state.tick + delay;
      blockUntil = blockFrom + BLOCK_HOLD_TICKS;
    }
    lastFoeFrame = foeFrame;
    const idle = me.action === 'idle' || me.action === 'walk' || me.action === 'jump';
    const busy = me.attack !== null;
    if (!idle && !busy) return { ...NO_INPUT };
    if (state.tick >= blockFrom && state.tick < blockUntil && !busy) {
      return { ...NO_INPUT, parry: true };
    }
    if (options.spamMeter && !busy && idle) {
      const near = (foe.x - me.x) ** 2 + (foe.z - me.z) ** 2 <= METER_RANGE ** 2;
      if (near && me.super >= SUPER_MAX) return { ...NO_INPUT, super: !me.previousInput.super };
      if (near && me.special >= SPECIAL_MAX) {
        return { ...NO_INPUT, special: !me.previousInput.special };
      }
    }
    const gapX = seen.x - me.x;
    const gapZ = seen.z - me.z;
    const reach = getMove('punch').reach;
    if (!busy && me.chain.length === 0 && gapX * gapX + gapZ * gapZ > (reach - CLOSE_ENOUGH) ** 2) {
      return {
        ...NO_INPUT,
        right: gapX > ALIGN,
        left: gapX < -ALIGN,
        down: gapZ > ALIGN,
        up: gapZ < -ALIGN,
      };
    }
    const sequence: AttackButton[] = getFighterDef(me.id).combos[0].sequence;
    const next = sequence[me.chain.length];
    const attack = me.attack;
    const cancelable = attack?.connected === true && attack.frame >= getMove(attack.moveId).startup;
    if (next === undefined || (busy && !cancelable) || state.tick < retryTick) {
      return { ...NO_INPUT };
    }
    delay = MIN_REACTION_TICKS + draw(REACTION_SPREAD);
    if (draw(PERCENT) < MISS_PCT) {
      retryTick = state.tick + delay;
      return { ...NO_INPUT };
    }
    return { ...NO_INPUT, [next]: !me.previousInput[next] };
  };
}
