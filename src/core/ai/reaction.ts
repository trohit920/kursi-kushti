/**
 * How the AI answers a ground warning that covers it: walk out of the zone if it can clear in time,
 * else jump over it, else press parry so a perfect block lands on the first active tick. The plan
 * is made once per warning; each tick then replays the plan as an input.
 */

import { ARENA_DEPTH, ARENA_WIDTH, DIAGONAL_WALK_PERMILLE, FIGHTER_HALF_WIDTH } from '../constants';
import { truncDiv } from '../geometry';
import { walkSpeedOf } from '../passives';
import { zoneContains } from '../telegraphs';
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

/** A walk with no buttons held. */
const NO_WALK: WalkMove = { left: false, right: false, up: false, down: false };

/** Thousandths per whole, for the diagonal walking share. */
const PERMILLE = 1000;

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
  /** Buttons held for a walk answer; all false for the other kinds. */
  walk: WalkMove;
}

/** Which of the four walking buttons a walk answer holds. */
export type WalkMove = Pick<InputFrame, 'left' | 'right' | 'up' | 'down'>;

/** The eight walking directions the AI can answer with: up, down, left, right, then the four diagonals. */
const WALK_CHOICES: readonly WalkMove[] = [
  { left: false, right: false, up: true, down: false },
  { left: false, right: false, up: false, down: true },
  { left: true, right: false, up: false, down: false },
  { left: false, right: true, up: false, down: false },
  { left: true, right: false, up: true, down: false },
  { left: false, right: true, up: true, down: false },
  { left: true, right: false, up: false, down: true },
  { left: false, right: true, up: false, down: true },
];

/** Per-axis step in world units of one walking tick, with the diagonal share applied. */
function axisStep(move: WalkMove, speed: number): { x: number; z: number } {
  const stepX = Number(move.right) - Number(move.left);
  const stepZ = Number(move.down) - Number(move.up);
  const diagonal = stepX !== 0 && stepZ !== 0;
  const axisSpeed = diagonal ? truncDiv(speed * DIAGONAL_WALK_PERMILLE, PERMILLE) : speed;
  return { x: stepX * axisSpeed, z: stepZ * axisSpeed };
}

/** Clamps a position on one axis to the walls the way walking does. */
function clampAxis(value: number, length: number): number {
  return Math.min(length - FIGHTER_HALF_WIDTH, Math.max(FIGHTER_HALF_WIDTH, value));
}

/** The walking steps over which a warning can hurt: the first and last count taken before a hit tick. */
interface HitWindow {
  first: number;
  last: number;
}

/**
 * Steps of walking in a direction before the AI is first outside the warning, or null when it is
 * still covered on any hit tick of the span. Walls clamp the simulated walk as they do in play.
 */
function stepsToClear(
  me: FighterState,
  warning: Telegraph,
  move: WalkMove,
  speed: number,
  span: HitWindow,
): number | null {
  const step = axisStep(move, speed);
  let cleared: number | null = null;
  for (let count = 0; count <= span.last; count++) {
    const body = {
      ...me,
      x: clampAxis(me.x + step.x * count, ARENA_WIDTH),
      z: clampAxis(me.z + step.z * count, ARENA_DEPTH),
    };
    const covered = zoneContains(warning, body);
    if (cleared === null && !covered) cleared = count;
    if (count >= span.first && covered) return null;
  }
  return cleared;
}

/** Picks the walking direction that clears the zone in the fewest steps, if it fits in the time left. */
function walkAnswer(
  me: FighterState,
  warning: Telegraph,
  span: HitWindow,
  speed: number,
): WalkMove | null {
  let best: WalkMove | null = null;
  let bestSteps = Number.POSITIVE_INFINITY;
  for (const choice of WALK_CHOICES) {
    const steps = stepsToClear(me, warning, choice, speed, span);
    if (steps !== null && steps < bestSteps) {
      best = choice;
      bestSteps = steps;
    }
  }
  return best;
}

/** Plans the answer to a warning; `answered` is the AI's dodge roll, false means it ignores it. */
export function planReaction(
  state: MatchState,
  me: FighterState,
  warning: Telegraph,
  answered: boolean,
  walkSpeed: number,
): AiReaction {
  const firstInput = state.tick + 1;
  const reaction: AiReaction = {
    activeTick: warning.activeTick,
    endTick: warning.endTick,
    kind: 'none',
    actTick: firstInput,
    walk: NO_WALK,
  };
  if (!answered) return reaction;
  const span = { first: warning.activeTick - firstInput + 1, last: warning.endTick - firstInput };
  const walk = walkAnswer(me, warning, span, walkSpeedOf(me, walkSpeed));
  if (walk !== null) return { ...reaction, kind: 'walk', walk };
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
    return { ...NO_INPUT, ...reaction.walk };
  }
  if (reaction.kind === 'jump') return { ...NO_INPUT, jump: tick === reaction.actTick };
  return { ...NO_INPUT, parry: tick >= reaction.actTick };
}
