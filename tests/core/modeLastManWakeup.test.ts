/** Last Man Standing: the reaction window after getting up (R43), and the clocks that run through a count. */

import { describe, expect, it } from 'vitest';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { WAKEUP_GRACE_TICKS } from '../../src/core/modes/lastMan';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { skipIntro } from './helpers';

const MASH_EVERY = 4;
const RISER_X = 800;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const PARRY: InputFrame = { ...NO_INPUT, parry: true };
const WALK_AWAY: InputFrame = { ...NO_INPUT, right: true };
/** Attacker punch presses to try, in ticks after the riser becomes free; negative is before it. */
const OFFSETS = Array.from({ length: 30 }, (_, index) => index - 12);
const RUN_ON_TICKS = 40;
const REACTION_TICK = 12;
/** The tick after the grace, the first on which a blow can land. */
const FIRST_OPEN_TICK = WAKEUP_GRACE_TICKS + 1;

/** What a riser does on a tick, counted from the tick it became free. */
type Riser = (since: number) => InputFrame;

/** A last man fight with fighter 1 knocked down and fighter 0 standing a gap away. */
function downed(gap: number): MatchState {
  const start = skipIntro(
    createMatch({ fighterIds: ['palti', 'kejri'], seed: 42, rules: 'lastman' }),
  );
  start.fighters[0].x = RISER_X - gap;
  start.fighters[1].x = RISER_X;
  start.fighters[1].health = 0;
  return stepMatch(start, [NO_INPUT, NO_INPUT]);
}

/** Whether side 1 is still mashing: on the count, with no rise begun. */
function isMashing(state: MatchState): boolean {
  return state.rules.kind === 'lastman' && state.rules.sides[1].riseTicks === 0;
}

/** Plays the rise and what follows; returns the ticks after free on which fighter 1 took a real hit. */
function play(gap: number, punchAt: number | null, riser: Riser, freeAt: number | null): number[] {
  let state = downed(gap);
  let free = freeAt;
  const hitTicks: number[] = [];
  for (let tick = 0; tick < 1000; tick++) {
    const since = free === null ? null : tick - free;
    const mash = isMashing(state) && state.fighters[1].action === 'ko' && tick % MASH_EVERY === 0;
    const up = state.fighters[1].action !== 'ko' && since !== null && since > 0;
    const second = mash ? PUNCH : up ? riser(since) : NO_INPUT;
    const first = since !== null && since === punchAt ? PUNCH : NO_INPUT;
    const before = state.fighters[1].action;
    state = stepMatch(state, [first, second]);
    if (free === null && before === 'ko' && state.fighters[1].action !== 'ko') free = tick;
    for (const event of state.events) {
      if (event.type === 'hit' && event.defender === 1) hitTicks.push(tick - (free ?? tick));
    }
    if (free !== null && tick - free > RUN_ON_TICKS) break;
  }
  return hitTicks;
}

/** The tick the riser becomes free, from a run with nobody attacking. */
function freeTick(gap: number): number {
  let state = downed(gap);
  for (let tick = 0; tick < 1000; tick++) {
    const mash = isMashing(state) && tick % MASH_EVERY === 0;
    state = stepMatch(state, [NO_INPUT, mash ? PUNCH : NO_INPUT]);
    if (state.fighters[1].action !== 'ko') return tick;
  }
  throw new RangeError('The riser never got up');
}

describe('the wake-up grace', () => {
  it('lasts 12 ticks', () => {
    expect(WAKEUP_GRACE_TICKS).toBe(12);
  });

  it('holds back every timed punch until the grace is over, and only then', () => {
    const { startup, active } = getMove('punch');
    const GAP = 100;
    const free = freeTick(GAP);
    for (const offset of OFFSETS) {
      const hits = play(GAP, offset, () => NO_INPUT, free);
      const lastActive = offset + startup + active - 1;
      if (lastActive < FIRST_OPEN_TICK) expect(hits).toEqual([]);
      else expect(hits.length).toBe(1);
      for (const tick of hits) expect(tick).toBeGreaterThanOrEqual(FIRST_OPEN_TICK);
    }
  });

  it.each([90, 110, 130, 145])(
    'lets a riser who presses parry at tick 12 block every timing, at a gap of %i',
    (gap) => {
      const free = freeTick(gap);
      for (const offset of OFFSETS) {
        const riser: Riser = (since) => (since >= REACTION_TICK ? PARRY : NO_INPUT);
        expect(play(gap, offset, riser, free)).toEqual([]);
      }
    },
  );

  it.each([140, 145, 149])(
    'lets a riser who walks away at tick 12 escape every timing, at a gap of %i',
    (gap) => {
      const free = freeTick(gap);
      for (const offset of OFFSETS) {
        const riser: Riser = (since) => (since >= REACTION_TICK ? WALK_AWAY : NO_INPUT);
        expect(play(gap, offset, riser, free)).toEqual([]);
      }
    },
  );

  it('leaves parry the answer from point blank, as a walk begun at tick 12 is too late there', () => {
    const GAP = 100;
    const free = freeTick(GAP);
    const riser: Riser = (since) => (since >= REACTION_TICK ? WALK_AWAY : NO_INPUT);
    const hit = OFFSETS.filter((offset) => play(GAP, offset, riser, free).length > 0);
    expect(hit.length).toBeGreaterThan(0);
  });

  it('lets the riser act while it is immune, and walking keeps the immunity', () => {
    const GAP = 100;
    const free = freeTick(GAP);
    const walking: Riser = () => WALK_AWAY;
    const lands = 5;
    expect(play(GAP, lands - getMove('punch').startup, walking, free)).toEqual([]);
  });

  it('ends the immunity the moment the riser attacks', () => {
    const GAP = 100;
    const free = freeTick(GAP);
    const { startup } = getMove('punch');
    const swings: Riser = (since) => (since === 1 ? PUNCH : NO_INPUT);
    const landing = 3;
    const hits = play(GAP, landing - startup, swings, free);
    expect(hits[0]).toBe(landing);
  });
});

describe('clocks during a count', () => {
  const COUNT_TICKS = 20;

  it('keeps passive timers and the parry lockout running', () => {
    const start = skipIntro(
      createMatch({ fighterIds: ['palti', 'cyber'], seed: 42, rules: 'lastman' }),
    );
    const fighter = start.fighters[1];
    fighter.health = 0;
    fighter.passive.shieldHp = 0;
    fighter.passive.shieldCooldown = 100;
    fighter.passive.armorCooldown = 100;
    fighter.passive.slowTicks = 100;
    fighter.parryLockoutTicks = 30;
    const down = stepMatch(start, [NO_INPUT, NO_INPUT]);
    let state = down;
    for (let tick = 0; tick < COUNT_TICKS; tick++) state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    const after = state.fighters[1];
    const before = down.fighters[1];
    expect(after.action).toBe('ko');
    expect(after.passive.shieldCooldown).toBe(before.passive.shieldCooldown - COUNT_TICKS);
    expect(after.passive.armorCooldown).toBe(before.passive.armorCooldown - COUNT_TICKS);
    expect(after.passive.slowTicks).toBe(before.passive.slowTicks - COUNT_TICKS);
    expect(after.parryLockoutTicks).toBe(before.parryLockoutTicks - COUNT_TICKS);
  });

  it('brings a broken shield back during the count', () => {
    const start = skipIntro(
      createMatch({ fighterIds: ['palti', 'cyber'], seed: 42, rules: 'lastman' }),
    );
    start.fighters[1].health = 0;
    start.fighters[1].passive.shieldHp = 0;
    start.fighters[1].passive.shieldCooldown = 5;
    let state = start;
    for (let tick = 0; tick < 8; tick++) state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.fighters[1].action).toBe('ko');
    expect(state.fighters[1].passive.shieldHp).toBeGreaterThan(0);
  });
});
