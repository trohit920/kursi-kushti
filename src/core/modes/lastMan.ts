/**
 * Last Man Standing: one continuous fight. A fighter at zero health falls and a ten second count runs;
 * fresh attack or jump presses earn the rise, and each rise gives back less health and asks for more
 * presses. A failed count loses, the fourth fall cannot be beaten, and a hard tick limit ends anything.
 */

import { type HitAdjust, NO_HIT_ADJUST } from '../attacks';
import { PERCENT_SCALE, TICKS_PER_SECOND } from '../constants';
import { advancePassive } from '../passives';
import { applyKnockback, integrate, stopWalking } from '../physics';
import { endRound, winnerByHealth } from '../rounds';
import type { FighterState, InputFrame, MatchState } from '../types';
import type { LastManRules, LastManSide } from './modeTypes';

const LASTMAN_COUNT_SECONDS = 10;
/** Length of the count: ten seconds. */
export const LASTMAN_COUNT_TICKS = LASTMAN_COUNT_SECONDS * TICKS_PER_SECOND;
/** Presses each rise asks for, by fall. */
export const LASTMAN_RISE_PRESSES: readonly number[] = [15, 25, 40];
/** Percent of maximum health each rise restores, by fall. */
export const LASTMAN_RISE_RESTORE_PCT: readonly number[] = [30, 20, 10];
/** The fall no count can be beaten on. */
export const LASTMAN_FALLS_TO_LOSE = 4;
/** Least time on the floor, so even the wildest mash gives the other fighter a breath. */
export const LASTMAN_MIN_DOWN_TICKS = 90;
/** Ticks of getting up, in which a fighter can neither be hit nor act. */
export const LASTMAN_RISE_TICKS = 40;

/**
 * Ticks after getting up in which a fighter cannot be hit, though it may act. A blow timed for the
 * first free tick would otherwise land before anyone could react (ruling R43); attacking ends it.
 */
export const WAKEUP_GRACE_TICKS = 12;

const STANDING: LastManSide = {
  falls: 0,
  countTicks: 0,
  downTicks: 0,
  presses: 0,
  riseTicks: 0,
  graceTicks: 0,
};
const SIDES = [0, 1] as const;
const PRESS_KEYS = ['punch', 'kick', 'special', 'super', 'jump'] as const;

/** Rules of a fresh Last Man Standing match. */
export function createLastManRules(): LastManRules {
  return { kind: 'lastman', sides: [STANDING, STANDING] };
}

/** Presses the rise from this fall asks for, or null on a fall that cannot be beaten. */
export function risePressesNeeded(falls: number): number | null {
  return LASTMAN_RISE_PRESSES[falls - 1] ?? null;
}

/** The rules of a match already known to be Last Man Standing, or a fresh set. */
function rulesOf(state: MatchState): LastManRules {
  return state.rules.kind === 'lastman' ? state.rules : createLastManRules();
}

/** Writes one side's state back into the match, as a new rules object. */
function setSide(state: MatchState, side: 0 | 1, next: LastManSide): void {
  const { sides } = rulesOf(state);
  state.rules = {
    kind: 'lastman',
    sides: side === 0 ? [next, sides[1]] : [sides[0], next],
  };
}

/** True when a fighter pressed any key that counts toward getting up, freshly this tick. */
function pressedAny(fighter: FighterState, input: InputFrame): boolean {
  return PRESS_KEYS.some((key) => input[key] && !fighter.previousInput[key]);
}

/** Adds this tick's fresh presses to each fighter on the count. */
export function countRisePresses(
  state: MatchState,
  inputs: readonly [InputFrame, InputFrame],
): void {
  for (const side of SIDES) {
    const entry = rulesOf(state).sides[side];
    const onCount = state.fighters[side].action === 'ko' && entry.riseTicks === 0;
    if (onCount && pressedAny(state.fighters[side], inputs[side])) {
      setSide(state, side, { ...entry, presses: entry.presses + 1 });
    }
  }
}

/** One tick of a fighter on the floor: it slides and lands and its timers run, and it does nothing else. */
export function stepDownedFighter(state: MatchState, side: 0 | 1, input: InputFrame): void {
  const fighter = state.fighters[side];
  advancePassive(state, side);
  fighter.parryLockoutTicks = Math.max(0, fighter.parryLockoutTicks - 1);
  stopWalking(fighter);
  if (!fighter.grounded) integrate(fighter);
  applyKnockback(fighter);
  fighter.previousInput = { ...input };
}

/** What the wake-up grace does to this tick's hits; a fighter who has started an attack gives it up. */
export function wakeupHitAdjust(state: MatchState): HitAdjust {
  if (state.rules.kind !== 'lastman') return NO_HIT_ADJUST;
  for (const side of SIDES) {
    const entry = rulesOf(state).sides[side];
    if (entry.graceTicks > 0 && state.fighters[side].attack !== null) {
      setSide(state, side, { ...entry, graceTicks: 0 });
    }
  }
  const { sides } = rulesOf(state);
  return { ...NO_HIT_ADJUST, immune: [sides[0].graceTicks > 0, sides[1].graceTicks > 0] };
}

/** Takes the tick just played off every wake-up grace. */
function runDownGrace(state: MatchState): void {
  for (const side of SIDES) {
    const entry = rulesOf(state).sides[side];
    if (entry.graceTicks > 0) setSide(state, side, { ...entry, graceTicks: entry.graceTicks - 1 });
  }
}

/** Drops every fighter who has just reached zero health and starts their count. */
function applyNewFalls(state: MatchState): void {
  for (const side of SIDES) {
    const fighter = state.fighters[side];
    if (fighter.health > 0 || fighter.action === 'ko') continue;
    fighter.action = 'ko';
    fighter.actionTicks = 0;
    fighter.attack = null;
    fighter.chain = [];
    fighter.chainTicksLeft = 0;
    fighter.bufferedButton = null;
    fighter.attackBuffer = null;
    stopWalking(fighter);
    state.telegraphs = state.telegraphs.filter((telegraph) => telegraph.owner !== side);
    const falls = rulesOf(state).sides[side].falls + 1;
    setSide(state, side, {
      falls,
      countTicks: LASTMAN_COUNT_TICKS,
      downTicks: 0,
      presses: 0,
      riseTicks: 0,
      graceTicks: 0,
    });
    state.events.push({ type: 'ko', fighter: side });
  }
}

/** Runs the clock of one fighter who is down: the count, or the getting up. */
function advanceDown(state: MatchState, side: 0 | 1): void {
  const fighter = state.fighters[side];
  if (fighter.action !== 'ko') return;
  const entry = rulesOf(state).sides[side];
  if (entry.riseTicks > 0) {
    const riseTicks = entry.riseTicks - 1;
    const graceTicks = riseTicks === 0 ? WAKEUP_GRACE_TICKS : 0;
    setSide(state, side, { ...entry, riseTicks, graceTicks });
    if (riseTicks === 0) fighter.action = 'idle';
    return;
  }
  const countTicks = Math.max(0, entry.countTicks - 1);
  setSide(state, side, { ...entry, countTicks, downTicks: entry.downTicks + 1 });
  const seconds = Math.ceil(countTicks / TICKS_PER_SECOND);
  if (countTicks > 0 && countTicks % TICKS_PER_SECOND === 0) {
    state.events.push({ type: 'countTick', fighter: side, seconds });
  }
}

/** True when a fighter on the count has earned the rise this tick. */
function hasEarnedRise(state: MatchState, side: 0 | 1): boolean {
  if (state.fighters[side].action !== 'ko') return false;
  const entry = rulesOf(state).sides[side];
  if (entry.riseTicks > 0) return false;
  const needed = risePressesNeeded(entry.falls);
  return needed !== null && entry.presses >= needed && entry.downTicks >= LASTMAN_MIN_DOWN_TICKS;
}

/** Gives a fighter its comeback health and starts it getting up. */
function beginRise(state: MatchState, side: 0 | 1): void {
  const fighter = state.fighters[side];
  const entry = rulesOf(state).sides[side];
  const pct = LASTMAN_RISE_RESTORE_PCT[entry.falls - 1] ?? 0;
  fighter.health = Math.trunc((fighter.maxHealth * pct) / PERCENT_SCALE);
  setSide(state, side, { ...entry, countTicks: 0, riseTicks: LASTMAN_RISE_TICKS });
  state.events.push({ type: 'fighterRise', fighter: side, health: fighter.health });
}

/** True when the other fighter is flat on the count, with no rise under way. */
function otherIsCounting(state: MatchState, side: 0 | 1): boolean {
  const other = side === 0 ? 1 : 0;
  return state.fighters[other].action === 'ko' && rulesOf(state).sides[other].riseTicks === 0;
}

/**
 * Starts every rise earned this tick. When both are down, the first up wins on the spot; two rises on
 * the same tick leave nobody first, so both get up and the fight goes on. Returns true if it ended.
 */
function applyRises(state: MatchState): boolean {
  const rising = SIDES.filter((side) => hasEarnedRise(state, side));
  const [only] = rising;
  if (rising.length === 1 && only !== undefined && otherIsCounting(state, only)) {
    beginRise(state, only);
    const riser = state.fighters[only];
    riser.action = 'idle';
    setSide(state, only, { ...rulesOf(state).sides[only], riseTicks: 0 });
    endRound(state, only);
    return true;
  }
  for (const side of rising) beginRise(state, side);
  return false;
}

/** Ends the round if anyone's count has run out; true if it did. */
function applyCountOuts(state: MatchState): boolean {
  const out = SIDES.filter((side) => {
    const entry = rulesOf(state).sides[side];
    return state.fighters[side].action === 'ko' && entry.riseTicks === 0 && entry.countTicks === 0;
  });
  const [first] = out;
  if (first === undefined) return false;
  endRound(state, out.length > 1 ? null : first === 0 ? 1 : 0);
  return true;
}

/** Runs falls, counts, rises and the hard limit at the end of a fight tick. */
export function settleLastMan(state: MatchState): void {
  runDownGrace(state);
  applyNewFalls(state);
  for (const side of SIDES) advanceDown(state, side);
  if (applyRises(state) || applyCountOuts(state)) return;
  state.roundTicksLeft = Math.max(0, state.roundTicksLeft - 1);
  if (state.roundTicksLeft === 0) endRound(state, winnerByHealth(state));
}
