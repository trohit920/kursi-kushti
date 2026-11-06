/**
 * A defender always gets a way out: after a full chain or a guard break a mashing attacker leaves a
 * free window, a first-free-tick counter-attack lands before the next opener, and a perfect-block
 * rhythm beats holding parry. Everything is real stepping at a wall, where the lock was found.
 */

import { describe, expect, it } from 'vitest';
import { CHAIN_LENGTH, SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { ROSTER_IDS, skipIntro } from './helpers';

/** Free ticks a defender must have between the end of its stun and the next opener landing. */
const MIN_ESCAPE_WINDOW_TICKS = 12;
const SEED = 42;
const ATTACKER_X = 1420;
const DEFENDER_X = 1500;
const OPEN_ATTACKER_X = 800;
const OPEN_DEFENDER_X = 880;
const RUN_TICKS = 900;
const SPACING = 8;
const PERCENT = 100;
const COUNTER_PUNCH_PERIOD = 2;
const COUNTER_LIMIT_TICKS = 240;
/** Parry rising edge every 33 ticks: just past the 30 tick re-press lockout, so every press is earned. */
const RHYTHM_PERIOD = 33;
const ZONE_RUN_TICKS = 400;

type Mash = 'punch' | 'kick' | 'alternate';
const MASHES: Mash[] = ['punch', 'kick', 'alternate'];
const PLACES = ['open', 'wall'] as const;
type Place = (typeof PLACES)[number];

/** Every ordered pair of different fighters. */
const ALL_PAIRS: Array<[string, string]> = ROSTER_IDS.flatMap((first) =>
  ROSTER_IDS.filter((second) => second !== first).map((second): [string, string] => [
    first,
    second,
  ]),
);

/** Attacker input: walks at the defender and presses attack buttons as fast as the rules allow. */
function mashInput(mash: Mash, state: MatchState, tick: number): InputFrame {
  const [me, foe] = state.fighters;
  const gapX = foe.x - me.x;
  const gapZ = foe.z - me.z;
  return {
    ...NO_INPUT,
    right: gapX > 0,
    left: gapX < 0,
    down: gapZ > SPACING,
    up: gapZ < -SPACING,
    punch: mash === 'punch' ? tick % 2 === 0 : mash === 'alternate' && tick % 4 === 0,
    kick: mash === 'kick' ? tick % 2 === 0 : mash === 'alternate' && tick % 4 === 2,
  };
}

/** True while a fighter is helpless from a hit, a block or a broken guard. */
function stunned(action: string): boolean {
  return action === 'hitstun' || action === 'blockstun' || action === 'guardBroken';
}

/** Starts a fight with the attacker as side 0 and both fighters at the wall (or in the open). */
function startFight(attacker: string, defender: string, place: Place): MatchState {
  const state = skipIntro(createMatch({ fighterIds: [attacker, defender], seed: SEED }));
  state.fighters[0].x = place === 'wall' ? ATTACKER_X : OPEN_ATTACKER_X;
  state.fighters[1].x = place === 'wall' ? DEFENDER_X : OPEN_DEFENDER_X;
  return state;
}

/** True when the tick landed or blocked an attack of side 0 on side 1. */
function attackerReached(state: MatchState): boolean {
  return state.events.some(
    (event) => (event.type === 'hit' || event.type === 'block') && event.attacker === 0,
  );
}

/**
 * Smallest run of defender ticks free of stun between the end of a stun and the next attack that
 * reaches it. With `holdsParry` only stuns that ended a broken guard count (plain blocks are the
 * defender's choice). Returns infinity when the defender was never reached twice.
 */
function minFreeWindow(
  attacker: string,
  defender: string,
  mash: Mash,
  holdsParry: boolean,
  place: Place = 'wall',
): number {
  let state = startFight(attacker, defender, place);
  let free = 0;
  let minFree = Number.POSITIVE_INFINITY;
  let reached = false;
  let stunSeen = false;
  let guardBroken = false;
  for (let tick = 0; tick < RUN_TICKS && state.phase === 'fight'; tick++) {
    state = stepMatch(state, [mashInput(mash, state, tick), { ...NO_INPUT, parry: holdsParry }]);
    const action = state.fighters[1].action;
    if (attackerReached(state)) {
      const counts = stunSeen && (!holdsParry || guardBroken);
      if (reached && counts && free > 0) minFree = Math.min(minFree, free);
      free = 0;
      reached = true;
      stunSeen = false;
      guardBroken = false;
    } else if (stunned(action)) {
      free = 0;
      stunSeen = true;
      guardBroken = guardBroken || action === 'guardBroken';
    } else {
      free += 1;
    }
  }
  return minFree;
}

/** Same measure after a special or a super that is blocked and breaks the guard, then punches follow. */
function minFreeAfterZone(attacker: string, defender: string, kind: 'special' | 'super'): number {
  let state = startFight(attacker, defender, 'wall');
  state.fighters[0].special = SPECIAL_MAX;
  state.fighters[0].super = SUPER_MAX;
  let free = 0;
  let broken = false;
  for (let tick = 0; tick < ZONE_RUN_TICKS && state.phase === 'fight'; tick++) {
    const press = tick === 0 ? { ...NO_INPUT, [kind]: true } : mashInput('punch', state, tick);
    state = stepMatch(state, [press, { ...NO_INPUT, parry: true }]);
    if (state.fighters[1].action === 'guardBroken') {
      broken = true;
      free = 0;
    } else if (broken) {
      if (attackerReached(state)) return free;
      free += 1;
    }
  }
  return Number.POSITIVE_INFINITY;
}

describe('a defender is never locked in', () => {
  it.each(ROSTER_IDS)('%s mashing leaves a free window after every full chain', (id) => {
    for (const place of PLACES) {
      for (const mash of MASHES) {
        const window = minFreeWindow(id, 'mody', mash, false, place);
        expect(window).toBeGreaterThanOrEqual(MIN_ESCAPE_WINDOW_TICKS);
      }
    }
  });

  it.each(MASHES)(
    '%s mashing leaves a free window after a broken guard, for all 182 pairs',
    (mash) => {
      for (const [attacker, defender] of ALL_PAIRS) {
        const window = minFreeWindow(attacker, defender, mash, true);
        expect(window, `${attacker} against ${defender}`).toBeGreaterThanOrEqual(
          MIN_ESCAPE_WINDOW_TICKS,
        );
      }
    },
  );

  it.each(['special', 'super'] as const)(
    'a blocked %s that breaks the guard leaves a free window, for all 182 pairs',
    (kind) => {
      for (const [attacker, defender] of ALL_PAIRS) {
        const window = minFreeAfterZone(attacker, defender, kind);
        expect(window, `${attacker} against ${defender}`).toBeGreaterThanOrEqual(
          MIN_ESCAPE_WINDOW_TICKS,
        );
      }
    },
  );
});

/** Which way the first stun comes: a hit that lands, or a guard that breaks. */
type Path = 'hit' | 'block';

/**
 * Plays a mashing attacker against a defender who counter-punches on every second tick once its first
 * stun has begun (a press made in the last 5 stun ticks fires on the first free tick). Returns the
 * tick on which the defender's counter landed and the tick on which the attacker's next opener
 * reached it, both counted from the end of the attacker's first full chain.
 */
function counterRace(
  attacker: string,
  mash: Mash,
  path: Path,
): { counterTick: number; openerTick: number } {
  let state = startFight(attacker, 'mody', 'wall');
  let counterOn = false;
  let chainEnd = -1;
  let counterTick = Number.POSITIVE_INFINITY;
  let openerTick = Number.POSITIVE_INFINITY;
  for (let tick = 0; tick < COUNTER_LIMIT_TICKS && state.phase === 'fight'; tick++) {
    const holding = path === 'block' && !counterOn;
    const punch = counterOn && tick % COUNTER_PUNCH_PERIOD === 0;
    state = stepMatch(state, [
      mashInput(mash, state, tick),
      { ...NO_INPUT, parry: holding, punch },
    ]);
    const [first, second] = state.fighters;
    const chainDone = first.chain.length >= CHAIN_LENGTH && first.attack?.connected === true;
    if (path === 'hit' ? second.action === 'hitstun' : chainDone) counterOn = true;
    if (chainEnd < 0 && chainDone) chainEnd = tick;
    if (chainEnd < 0) continue;
    if (state.events.some((event) => event.type === 'hit' && event.attacker === 1)) {
      counterTick = Math.min(counterTick, tick);
    }
    if (tick > chainEnd && attackerReached(state)) openerTick = Math.min(openerTick, tick);
  }
  return { counterTick, openerTick };
}

describe('a first-free-tick counter-attack', () => {
  const cases = ROSTER_IDS.flatMap((id) =>
    MASHES.flatMap((mash) => (['hit', 'block'] as const).map((path) => [id, mash, path] as const)),
  );

  it.each(cases)(
    '%s mashing %s, first stun by %s: the counter lands before the next opener',
    (id, mash, path) => {
      const race = counterRace(id, mash, path);
      expect(race.counterTick).toBeLessThan(race.openerTick);
      expect(race.counterTick).toBeLessThan(Number.POSITIVE_INFINITY);
    },
  );
});

/** Fraction of its health, in percent, the defender (mody) loses in 15 seconds against a mashing attacker. */
function damageShare(attacker: string, mash: Mash, rhythm: boolean): number {
  let state = startFight(attacker, 'mody', 'wall');
  const start = state.fighters[1].maxHealth;
  for (let tick = 0; tick < RUN_TICKS && state.phase === 'fight'; tick++) {
    const parry = rhythm ? tick % RHYTHM_PERIOD !== RHYTHM_PERIOD - 1 : true;
    state = stepMatch(state, [mashInput(mash, state, tick), { ...NO_INPUT, parry }]);
  }
  return ((start - Math.max(0, state.fighters[1].health)) * PERCENT) / start;
}

describe('a perfect-block rhythm', () => {
  it.each(ROSTER_IDS)('%s mashing: takes less than half the damage of holding parry only', (id) => {
    for (const mash of ['punch', 'alternate'] as const) {
      const held = damageShare(id, mash, false);
      const rhythmic = damageShare(id, mash, true);
      expect(held).toBeGreaterThan(0);
      expect(rhythmic).toBeLessThan(held / 2);
    }
  });
});
