/**
 * How the AI answers a ground warning that covers it: walk out of the zone if it can clear in time,
 * else jump over it, else press parry so a perfect block lands on the first active tick. The plan
 * is made once per warning; each tick then replays the plan as an input.
 */

import { ARENA_WIDTH, FIGHTER_HALF_WIDTH } from '../constants';
import { getFighterDef } from '../data/fighters';
import {
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
  type Telegraph,
} from '../types';

/**
 * Ticks before the first active tick at which a jump is pressed. A jump keeps the feet above
 * ZONE_MAX_HIT_Y from 7 to 32 ticks after the press, so 12 covers the longest active window (8).
 */
const JUMP_LEAD_TICKS = 12;

/** Ticks before the first active tick at which parry is pressed: inside the 8 tick perfect-block timing. */
const PARRY_LEAD_TICKS = 4;

/** What the AI does about one warning. */
export type ReactionKind = 'none' | 'walk' | 'jump' | 'parry';

/** The AI's answer to one warning, fixed when it first judged the warning. */
export interface AiReaction {
  /** Active tick of the warning this answers; identifies it. */
  activeTick: number;
  /** Tick after the last active frame; the answer ends here. */
  endTick: number;
  kind: ReactionKind;
  /** First match tick on which the jump or parry input is made. */
  actTick: number;
  /** Direction of a walk answer. */
  walkRight: boolean;
}

/** Walking distance that clears the zone to the left, or null if a wall is in the way. */
function leftEscape(me: FighterState, warning: Telegraph): number | null {
  const target = warning.x0 - FIGHTER_HALF_WIDTH;
  return target < FIGHTER_HALF_WIDTH ? null : me.x - target;
}

/** Walking distance that clears the zone to the right, or null if a wall is in the way. */
function rightEscape(me: FighterState, warning: Telegraph): number | null {
  const target = warning.x1 + FIGHTER_HALF_WIDTH;
  return target > ARENA_WIDTH - FIGHTER_HALF_WIDTH ? null : target - me.x;
}

/** Picks the walk answer that clears the zone in the fewest steps, if it fits in the time left. */
function walkAnswer(
  me: FighterState,
  warning: Telegraph,
  ticksToWalk: number,
): { walkRight: boolean } | null {
  const speed = getFighterDef(me.id).walkSpeed;
  const left = leftEscape(me, warning);
  const right = rightEscape(me, warning);
  const goRight = right !== null && (left === null || right < left);
  const distance = goRight ? right : left;
  return distance !== null && distance <= speed * ticksToWalk ? { walkRight: goRight } : null;
}

/** Plans the answer to a warning; `answered` is the AI's dodge roll, false means it ignores it. */
export function planReaction(
  state: MatchState,
  me: FighterState,
  warning: Telegraph,
  answered: boolean,
): AiReaction {
  const firstInput = state.tick + 1;
  const reaction: AiReaction = {
    activeTick: warning.activeTick,
    endTick: warning.endTick,
    kind: 'none',
    actTick: firstInput,
    walkRight: false,
  };
  if (!answered) return reaction;
  const walk = walkAnswer(me, warning, warning.activeTick - firstInput + 1);
  if (walk !== null) return { ...reaction, kind: 'walk', walkRight: walk.walkRight };
  if (!me.grounded) return reaction;
  if (warning.activeTick - JUMP_LEAD_TICKS >= firstInput) {
    return { ...reaction, kind: 'jump', actTick: warning.activeTick - JUMP_LEAD_TICKS };
  }
  const pressTick = Math.max(
    firstInput + Number(me.previousInput.parry),
    warning.activeTick - PARRY_LEAD_TICKS,
  );
  return pressTick <= warning.activeTick
    ? { ...reaction, kind: 'parry', actTick: pressTick }
    : reaction;
}

/** Returns the input a reaction calls for on this tick, or null when it has nothing to say. */
export function reactionInput(state: MatchState, reaction: AiReaction | null): InputFrame | null {
  const tick = state.tick + 1;
  if (reaction === null || reaction.kind === 'none' || tick > reaction.endTick) return null;
  if (reaction.kind === 'walk') {
    return { ...NO_INPUT, right: reaction.walkRight, left: !reaction.walkRight };
  }
  if (reaction.kind === 'jump') return { ...NO_INPUT, jump: tick === reaction.actTick };
  return { ...NO_INPUT, parry: tick >= reaction.actTick };
}
