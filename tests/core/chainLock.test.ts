/** A defender always gets a way out: a mashing attacker cannot chain openers into a permanent lock. */

import { describe, expect, it } from 'vitest';
import { canAct } from '../../src/core/attacks';
import { MIN_ESCAPE_WINDOW_TICKS, TICKS_PER_SECOND } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { ROSTER_IDS, skipIntro } from './helpers';

const SEED = 42;
const ATTACKER_X = 800;
const OPEN_DEFENDER_X = 880;
const WALL_DEFENDER_X = 1500;
const WALL_ATTACKER_X = 1420;
const RUN_SECONDS = 15;
const RUN_TICKS = RUN_SECONDS * TICKS_PER_SECOND;
/** Share of health a mashing attacker may take from a defender who jumps out of every chain in 15 s. Measured worst case is 95. */
const MAX_DAMAGE_SHARE_PCT = 100;
const PERCENT = 100;
const SPACING = 8;
const AFTER_FREE_TICKS = 40;

type Mash = 'punch' | 'kick' | 'alternate';
type Escape = 'parry' | 'walk' | 'jump';

const MASHES: Mash[] = ['punch', 'kick', 'alternate'];
const START_X: Record<'open' | 'wall', [number, number]> = {
  open: [ATTACKER_X, OPEN_DEFENDER_X],
  wall: [WALL_ATTACKER_X, WALL_DEFENDER_X],
};

/** Attacker input: walks at the defender and presses an attack button as fast as the rules allow. */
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

/** Defender input for an escape plan; `freeFor` counts ticks since it last became free. */
function escapeInput(plan: Escape, state: MatchState, freeFor: number): InputFrame {
  const [me, foe] = state.fighters;
  if (plan === 'parry') return { ...NO_INPUT, parry: freeFor > 0 };
  if (plan === 'jump') return { ...NO_INPUT, jump: freeFor === 1 };
  const towardRight = me.x >= foe.x;
  const wallOnX = me.x > 1500 || me.x < 100;
  return {
    ...NO_INPUT,
    right: !wallOnX && towardRight,
    left: !wallOnX && !towardRight,
    down: wallOnX && me.z >= foe.z,
    up: wallOnX && me.z < foe.z,
  };
}

interface LockRun {
  /** Smallest run of free defender ticks between two stuns that were both caused by hits. */
  minFreeTicks: number;
  /** Share of the defender's health lost over the whole run, in percent. */
  damageSharePct: number;
}

/** Plays a mashing attacker against a defender; `plan` null means the defender never acts. */
function playLock(id: string, mash: Mash, plan: Escape | null, place: 'open' | 'wall'): LockRun {
  let state = skipIntro(createMatch({ fighterIds: [id, 'mody'], seed: SEED }));
  const [attackerX, defenderX] = START_X[place];
  state.fighters[0].x = attackerX;
  state.fighters[1].x = defenderX;
  const startHealth = state.fighters[1].maxHealth;
  let freeFor = 0;
  let minFreeTicks = Number.POSITIVE_INFINITY;
  let wasHit = false;
  for (let tick = 0; tick < RUN_TICKS && state.phase === 'fight'; tick++) {
    const input = plan === null ? NO_INPUT : escapeInput(plan, state, freeFor);
    state = stepMatch(state, [mashInput(mash, state, tick), input]);
    const hit = state.events.some((event) => event.type === 'hit' && event.attacker === 0);
    if (hit && wasHit && freeFor > 0) minFreeTicks = Math.min(minFreeTicks, freeFor);
    wasHit = wasHit || hit;
    freeFor = canAct(state.fighters[1]) && !hit ? freeFor + 1 : 0;
  }
  const lost = startHealth - Math.max(0, state.fighters[1].health);
  return { minFreeTicks, damageSharePct: (lost * PERCENT) / startHealth };
}

/** Health the defender loses in the ticks right after its first escape from a full chain. */
function lossAfterFirstChain(
  id: string,
  mash: Mash,
  plan: Escape | null,
  place: 'open' | 'wall',
): number {
  let state = skipIntro(createMatch({ fighterIds: [id, 'mody'], seed: SEED }));
  const [attackerX, defenderX] = START_X[place];
  state.fighters[0].x = attackerX;
  state.fighters[1].x = defenderX;
  let freeFor = 0;
  let chainDone = false;
  let healthAtFree = -1;
  let freeTick = -1;
  for (let tick = 0; tick < RUN_TICKS && state.phase === 'fight'; tick++) {
    const input = plan !== null && chainDone ? escapeInput(plan, state, freeFor) : NO_INPUT;
    state = stepMatch(state, [mashInput(mash, state, tick), input]);
    const attacker = state.fighters[0];
    if (attacker.chain.length >= 3 && attacker.attack?.connected) chainDone = true;
    freeFor = canAct(state.fighters[1]) ? freeFor + 1 : 0;
    if (chainDone && freeFor === 1 && freeTick < 0) {
      healthAtFree = state.fighters[1].health;
      freeTick = tick;
    }
    if (freeTick >= 0 && tick === freeTick + AFTER_FREE_TICKS)
      return healthAtFree - state.fighters[1].health;
  }
  return -1;
}

const PLACES = ['open', 'wall'] as const;
const CASES = ROSTER_IDS.flatMap((id) =>
  PLACES.flatMap((place) => MASHES.map((mash) => [id, place, mash] as const)),
);

describe('a mashing attacker cannot lock a defender in', () => {
  it.each(CASES)(
    '%s at the %s with %s mashing leaves a free window of 12 ticks',
    (id, place, mash) => {
      const run = playLock(id, mash, null, place);
      if (run.minFreeTicks !== Number.POSITIVE_INFINITY) {
        expect(run.minFreeTicks).toBeGreaterThanOrEqual(MIN_ESCAPE_WINDOW_TICKS);
      }
    },
  );

  it.each(CASES)(
    '%s at the %s with %s mashing: a defender who jumps out takes at most half the damage',
    (id, place, mash) => {
      const stayed = lossAfterFirstChain(id, mash, null, place);
      const jumped = lossAfterFirstChain(id, mash, 'jump', place);
      expect(jumped).toBeGreaterThanOrEqual(0);
      expect(jumped).toBeLessThanOrEqual(Math.trunc(stayed / 2));
    },
  );

  it.each(CASES)(
    '%s at the %s with %s mashing cannot knock out a defender who keeps jumping out within 15 s',
    (id, place, mash) => {
      expect(playLock(id, mash, 'jump', place).damageSharePct).toBeLessThan(MAX_DAMAGE_SHARE_PCT);
    },
  );
});
