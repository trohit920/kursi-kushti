/** Last Man Standing: the fall, the count, the mash, the shrinking comebacks and the hard limit. */

import { describe, expect, it } from 'vitest';
import { MODE_TICK_LIMIT } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  LASTMAN_COUNT_TICKS,
  LASTMAN_FALLS_TO_LOSE,
  LASTMAN_MIN_DOWN_TICKS,
  LASTMAN_RISE_PRESSES,
  LASTMAN_RISE_RESTORE_PCT,
  LASTMAN_RISE_TICKS,
} from '../../src/core/modes/lastMan';
import type { LastManRules } from '../../src/core/modes/modeTypes';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, skipIntro } from './helpers';

const SEED = 42;
const MASH_EVERY = 4;
const SLOW_MASH_EVERY = 10;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const PERCENT = 100;

/** A last man fight past its intro, with shieldless fighters side by side. */
function fight(ids: [string, string] = ['mody', 'kejri']): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ids, seed: SEED, rules: 'lastman' }));
  state.fighters[0].x = 760;
  state.fighters[1].x = 840;
  return state;
}

/** The rules of a last man match. */
function rulesOf(state: MatchState): LastManRules {
  if (state.rules.kind !== 'lastman') throw new TypeError('Not a last man match');
  return state.rules;
}

/** Knocks the given sides down on the next step. */
function knock(state: MatchState, sides: readonly (0 | 1)[]): MatchState {
  const fighters = state.fighters.map((fighter, side) =>
    sides.includes(side as 0 | 1) ? { ...fighter, health: 0 } : fighter,
  ) as MatchState['fighters'];
  return stepMatch({ ...state, fighters }, [NO_INPUT, NO_INPUT]);
}

/** Mash input for one tick: a fresh press every `every` ticks. */
function mash(tick: number, every: number): InputFrame {
  return tick % every === 0 ? PUNCH : NO_INPUT;
}

/** Steps until the side stands free again or the match leaves the fight; returns state and ticks. */
function untilUp(
  start: MatchState,
  side: 0 | 1,
  every: number | null,
): { state: MatchState; ticks: number } {
  let state = start;
  let ticks = 0;
  while (state.phase === 'fight' && state.fighters[side].action === 'ko') {
    const press = every === null ? NO_INPUT : mash(ticks, every);
    state = stepMatch(state, side === 0 ? [press, NO_INPUT] : [NO_INPUT, press]);
    ticks += 1;
    if (ticks > LASTMAN_COUNT_TICKS + LASTMAN_RISE_TICKS + 2) throw new RangeError('Count ran on');
  }
  return { state, ticks };
}

describe('createMatch rules', () => {
  it('defaults to classic rules', () => {
    expect(createMatch({ fighterIds: ['mody', 'kejri'], seed: 1 }).rules).toEqual({
      kind: 'classic',
    });
  });

  it('fights last man as one continuous fall-limited round with no clock pressure', () => {
    const state = createMatch({ fighterIds: ['mody', 'kejri'], seed: 1, rules: 'lastman' });
    expect(state.maxRounds).toBe(1);
    expect(state.roundTicksLeft).toBe(MODE_TICK_LIMIT);
    expect(rulesOf(state).sides[0].falls).toBe(0);
  });
});

describe('the fall and the count', () => {
  it('drops a fighter at zero health and starts a ten second count', () => {
    const state = knock(fight(), [1]);
    expect(state.phase).toBe('fight');
    expect(state.fighters[1].action).toBe('ko');
    const side = rulesOf(state).sides[1];
    expect(side.falls).toBe(1);
    expect(LASTMAN_COUNT_TICKS).toBe(600);
    expect(side.countTicks).toBeGreaterThan(LASTMAN_COUNT_TICKS - 2);
    expect(state.events).toContainEqual({ type: 'ko', fighter: 1 });
  });

  it('counts a fighter out who never presses, and the other wins', () => {
    const { state, ticks } = untilUp(knock(fight(), [1]), 1, null);
    expect(ticks).toBeGreaterThan(LASTMAN_COUNT_TICKS - 3);
    expect(ticks).toBeLessThanOrEqual(LASTMAN_COUNT_TICKS);
    expect(state.phase).toBe('roundEnd');
    expect(state.roundWins).toEqual([1, 0]);
  });

  it('lets the standing fighter swing but never hit the downed one, zone or fist', () => {
    let state = knock(fight(), [1]);
    state.fighters[0].special = 1200;
    state = stepMatch(state, [{ ...NO_INPUT, special: true }, NO_INPUT]);
    let hits = 0;
    for (let tick = 0; tick < 90; tick++) {
      state = stepMatch(state, [mash(tick, MASH_EVERY), NO_INPUT]);
      hits += state.events.filter((event) => event.type === 'hit').length;
    }
    expect(hits).toBe(0);
    expect(state.fighters[1].health).toBe(0);
    expect(state.fighters[1].action).toBe('ko');
  });

  it('keeps a downed fighter from walking, jumping or attacking', () => {
    const start = knock(fight(), [1]);
    const { x, z } = start.fighters[1];
    let state = start;
    for (let tick = 0; tick < 40; tick++) {
      const input: InputFrame = { ...NO_INPUT, left: true, up: true, jump: tick % 2 === 0 };
      state = stepMatch(state, [NO_INPUT, input]);
    }
    expect(state.fighters[1].attack).toBeNull();
    expect(state.fighters[1].grounded).toBe(true);
    expect(state.fighters[1].x).toBe(x);
    expect(state.fighters[1].z).toBe(z);
  });

  it('never mutates its input during a count', () => {
    const state = deepFreeze(knock(fight(), [1]));
    expect(() => stepMatch(state, [NO_INPUT, PUNCH])).not.toThrow();
  });
});

describe('mashing up', () => {
  it('rises sooner the faster the presses come', () => {
    const fast = untilUp(knock(fight(), [1]), 1, MASH_EVERY);
    const slow = untilUp(knock(fight(), [1]), 1, SLOW_MASH_EVERY);
    expect(fast.state.phase).toBe('fight');
    expect(slow.state.phase).toBe('fight');
    expect(fast.ticks).toBeLessThan(slow.ticks);
  });

  it('counts a fresh press of any attack or jump, but not a held key, parry or walking', () => {
    const pressesAfter = (input: (tick: number) => InputFrame): number => {
      let state = knock(fight(), [1]);
      for (let tick = 0; tick < 8; tick++) state = stepMatch(state, [NO_INPUT, input(tick)]);
      return rulesOf(state).sides[1].presses;
    };
    const toggled = (key: keyof InputFrame) => (tick: number) =>
      tick % 2 === 0 ? { ...NO_INPUT, [key]: true } : NO_INPUT;
    for (const key of ['punch', 'kick', 'special', 'super', 'jump'] as const) {
      expect(pressesAfter(toggled(key))).toBe(4);
    }
    expect(pressesAfter(() => PUNCH)).toBe(1);
    expect(pressesAfter(toggled('parry'))).toBe(0);
    expect(pressesAfter(toggled('left'))).toBe(0);
  });

  it('cannot rise before the least time down, however fast the mash', () => {
    const { ticks } = untilUp(knock(fight(), [1]), 1, 2);
    expect(ticks).toBeGreaterThanOrEqual(LASTMAN_MIN_DOWN_TICKS + LASTMAN_RISE_TICKS - 1);
  });

  it('keeps a rising fighter safe and unable to act until it is up', () => {
    let state = knock(fight(), [1]);
    let tick = 0;
    while (rulesOf(state).sides[1].riseTicks === 0) {
      state = stepMatch(state, [NO_INPUT, mash(tick, MASH_EVERY)]);
      tick += 1;
    }
    const risenHealth = state.fighters[1].health;
    expect(risenHealth).toBeGreaterThan(0);
    expect(state.events.some((event) => event.type === 'fighterRise')).toBe(true);
    for (let i = 1; i < LASTMAN_RISE_TICKS - 1; i++) {
      state = stepMatch(state, [mash(i, MASH_EVERY), mash(i, MASH_EVERY)]);
      expect(state.fighters[1].action).toBe('ko');
      expect(state.fighters[1].attack).toBeNull();
      expect(state.fighters[1].health).toBe(risenHealth);
    }
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.fighters[1].action).not.toBe('ko');
  });

  it('restores 30, then 20, then 10 percent, and the fourth fall always loses by count', () => {
    let state = fight();
    const max = state.fighters[1].maxHealth;
    LASTMAN_RISE_RESTORE_PCT.forEach((pct, fall) => {
      const needed = LASTMAN_RISE_PRESSES[fall] ?? 0;
      expect(needed).toBeGreaterThan(0);
      state = untilUp(knock(state, [1]), 1, MASH_EVERY).state;
      expect(state.phase).toBe('fight');
      expect(state.fighters[1].health).toBe(Math.trunc((max * pct) / PERCENT));
      expect(rulesOf(state).sides[1].falls).toBe(fall + 1);
    });
    expect(LASTMAN_FALLS_TO_LOSE).toBe(4);
    const { state: ended, ticks } = untilUp(knock(state, [1]), 1, 2);
    expect(ended.phase).toBe('roundEnd');
    expect(ended.roundWins).toEqual([1, 0]);
    expect(ticks).toBeGreaterThan(LASTMAN_COUNT_TICKS - 3);
  });
});

describe('both down', () => {
  it('gives the match to the first to rise', () => {
    let state = knock(fight(), [0, 1]);
    for (let tick = 0; tick < LASTMAN_COUNT_TICKS && state.phase === 'fight'; tick++) {
      const fast = mash(tick, MASH_EVERY);
      const slow = mash(tick, SLOW_MASH_EVERY);
      state = stepMatch(state, [slow, fast]);
    }
    expect(state.phase).toBe('roundEnd');
    expect(state.roundWins).toEqual([0, 1]);
    expect(state.fighters[1].health).toBeGreaterThan(0);
    expect(state.fighters[0].action).toBe('ko');
  });

  it('lets both rise and fight on when they rise on the same tick', () => {
    let state = knock(fight(), [0, 1]);
    let tick = 0;
    while (state.fighters[0].action === 'ko' && tick < LASTMAN_COUNT_TICKS) {
      state = stepMatch(state, [mash(tick, MASH_EVERY), mash(tick, MASH_EVERY)]);
      tick += 1;
    }
    expect(state.phase).toBe('fight');
    expect(state.fighters[0].health).toBe(state.fighters[1].health);
    expect(state.fighters[1].action).not.toBe('ko');
  });

  it('is a draw when both are counted out together', () => {
    let state = knock(fight(), [0, 1]);
    for (let tick = 0; tick < LASTMAN_COUNT_TICKS && state.phase === 'fight'; tick++) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    }
    expect(state.phase).toBe('roundEnd');
    expect(state.roundWins).toEqual([0, 0]);
  });
});

describe('the hard limit', () => {
  it('decides by health share when the tick budget runs out', () => {
    let state = fight();
    state.fighters[0].health = 900;
    state.roundTicksLeft = 3;
    for (let tick = 0; tick < 3; tick++) state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.phase).toBe('roundEnd');
    expect(state.roundWins).toEqual([0, 1]);
  });

  it('ends a match where nobody does anything', () => {
    let state = createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED, rules: 'lastman' });
    let ticks = 0;
    while (state.phase !== 'matchEnd') {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      ticks += 1;
      if (ticks > MODE_TICK_LIMIT + 1000) throw new RangeError('The match hung');
    }
    expect(state.isDraw).toBe(true);
  });
});
