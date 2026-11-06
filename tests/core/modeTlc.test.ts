/** TLC: seeded item spawns, walking over them, what they do for three hits, and the table. */

import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES } from '../../src/core/ai/difficulty';
import { ARENA_DEPTH, ARENA_WIDTH, FIGHTER_HALF_WIDTH, MAX_HEALTH } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import type { FloorItem, HeldItem, TlcRules } from '../../src/core/modes/modeTypes';
import {
  CHAIR_DAMAGE_BONUS_PCT,
  ITEM_CLEAR_RADIUS,
  ITEM_FLOOR_CAP,
  ITEM_HITS,
  ITEM_SPAWN_INTERVAL_TICKS,
  LADDER_REACH_BONUS,
  TABLE_DAMAGE,
  TABLE_FLOOR_CAP,
} from '../../src/core/modes/tlc';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const LONG_WAIT = 1_000_000;
const PUNCH_DAMAGE = 40;
const PUNCH_REACH = 110;
const STRIKE_TICKS = 10;
const RECOVER_TICKS = 50;

/** A TLC fight past its intro, between fighters with no passive on their damage; no spawn is due. */
function fight(quiet = true): MatchState {
  const state = skipIntro(
    createMatch({ fighterIds: ['palti', 'kejri'], seed: SEED, rules: 'tlc' }),
  );
  if (quiet) state.rules = { ...rulesOf(state), ticksToSpawn: LONG_WAIT };
  return state;
}

/** The rules of a TLC match. */
function rulesOf(state: MatchState): TlcRules {
  if (state.rules.kind !== 'tlc') throw new TypeError('Not a TLC match');
  return state.rules;
}

/** The same state with the given floor items and held items. */
function withItems(
  state: MatchState,
  items: FloorItem[],
  held: [HeldItem | null, HeldItem | null] = [null, null],
): MatchState {
  return { ...state, rules: { ...rulesOf(state), items, held } };
}

/** Places a fighter on the floor. */
function place(state: MatchState, side: 0 | 1, x: number, z: number): void {
  state.fighters[side].x = x;
  state.fighters[side].z = z;
}

/** Lands one punch of fighter 0 at fighter 1; returns the state and the damage done. */
function punchOnce(start: MatchState): { state: MatchState; damage: number } {
  let state = stepMatch(start, [PUNCH, NO_INPUT]);
  for (let i = 0; i < STRIKE_TICKS; i++) state = stepMatch(state, [NO_INPUT, NO_INPUT]);
  const damage = start.fighters[1].health - state.fighters[1].health;
  return { state: run(state, [NO_INPUT, NO_INPUT], RECOVER_TICKS), damage };
}

describe('item spawns', () => {
  /** Runs a quiet fight and returns every item ever seen. */
  function spawned(seed: number, ticks: number): FloorItem[] {
    let state = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed, rules: 'tlc' }));
    const seen = new Map<number, FloorItem>();
    for (let tick = 0; tick < ticks; tick++) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      for (const item of rulesOf(state).items) seen.set(item.id, item);
    }
    return [...seen.values()];
  }

  it('starts with an empty floor, and one fall with no clock pressure', () => {
    const state = createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED, rules: 'tlc' });
    expect(state.maxRounds).toBe(1);
    expect(rulesOf(state).items).toEqual([]);
  });

  it('spawns at fixed intervals up to the cap, and then stops', () => {
    let state = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED, rules: 'tlc' }));
    const counts: number[] = [];
    const seenAt: number[] = [];
    for (let tick = 1; tick <= ITEM_SPAWN_INTERVAL_TICKS * (ITEM_FLOOR_CAP + 3); tick++) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      const count = rulesOf(state).items.length;
      if (count > (counts.at(-1) ?? 0)) seenAt.push(tick);
      counts.push(count);
    }
    expect(Math.max(...counts)).toBe(ITEM_FLOOR_CAP);
    const gaps = seenAt.slice(1).map((tick, index) => tick - (seenAt[index] ?? 0));
    for (const gap of gaps) expect(gap).toBe(ITEM_SPAWN_INTERVAL_TICKS);
  });

  it('repeats for a seed and differs across seeds', () => {
    const ticks = ITEM_SPAWN_INTERVAL_TICKS * ITEM_FLOOR_CAP;
    expect(spawned(5, ticks)).toEqual(spawned(5, ticks));
    expect(spawned(5, ticks)).not.toEqual(spawned(6, ticks));
  });

  it('places each item clear of both fighters, inside the floor, on whole numbers', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      let state = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed, rules: 'tlc' }));
      for (let tick = 0; tick < ITEM_SPAWN_INTERVAL_TICKS * ITEM_FLOOR_CAP; tick++) {
        const before = rulesOf(state).items.length;
        state = stepMatch(state, [NO_INPUT, NO_INPUT]);
        const fresh = rulesOf(state).items.slice(before);
        for (const item of fresh) {
          expect(Number.isInteger(item.x) && Number.isInteger(item.z)).toBe(true);
          expect(item.x).toBeGreaterThan(0);
          expect(item.x).toBeLessThan(ARENA_WIDTH);
          expect(item.z).toBeGreaterThan(0);
          expect(item.z).toBeLessThan(ARENA_DEPTH);
          for (const fighter of state.fighters) {
            const distance = Math.hypot(item.x - fighter.x, item.z - fighter.z);
            expect(distance).toBeGreaterThanOrEqual(ITEM_CLEAR_RADIUS - 1);
          }
        }
      }
    }
  });

  it('never lets tables fill the floor, so there is always something to pick up', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      let state = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed, rules: 'tlc' }));
      state = run(state, [NO_INPUT, NO_INPUT], ITEM_SPAWN_INTERVAL_TICKS * (ITEM_FLOOR_CAP + 3));
      const tables = rulesOf(state).items.filter((item) => item.kind === 'table');
      expect(tables.length).toBeLessThanOrEqual(TABLE_FLOOR_CAP);
    }
  });

  it('brings out all three kinds', () => {
    const kinds = new Set<string>();
    for (const seed of [1, 2, 3, 4]) {
      const items = spawned(seed, ITEM_SPAWN_INTERVAL_TICKS * ITEM_FLOOR_CAP);
      for (const item of items) kinds.add(item.kind);
    }
    expect([...kinds].sort()).toEqual(['chair', 'ladder', 'table']);
  });

  it('survives a JSON round trip mid-fight and steps on identically', () => {
    let state = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED, rules: 'tlc' }));
    state = run(state, [NO_INPUT, NO_INPUT], ITEM_SPAWN_INTERVAL_TICKS * 2);
    const copy = JSON.parse(JSON.stringify(state)) as MatchState;
    expect(run(copy, [NO_INPUT, NO_INPUT], 900)).toEqual(run(state, [NO_INPUT, NO_INPUT], 900));
  });

  it('never draws from the generator outside TLC', () => {
    const classic = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED }));
    const after = run(classic, [NO_INPUT, NO_INPUT], ITEM_SPAWN_INTERVAL_TICKS * 2);
    expect(after.rngState).toBe(classic.rngState);
  });
});

describe('picking up', () => {
  const chair: FloorItem = { id: 1, kind: 'chair', x: 600, z: 450 };
  const ladder: FloorItem = { id: 2, kind: 'ladder', x: 640, z: 450 };

  it('picks up a chair or ladder by walking over it', () => {
    const state = withItems(fight(), [chair]);
    place(state, 0, 600 - 20, 450);
    const after = stepMatch(state, [{ ...NO_INPUT, right: true }, NO_INPUT]);
    expect(rulesOf(after).held[0]).toEqual({ kind: 'chair', hitsLeft: ITEM_HITS });
    expect(rulesOf(after).items).toEqual([]);
    expect(after.events).toContainEqual({ type: 'itemPickup', fighter: 0, item: 'chair' });
  });

  it('holds only one, leaving the second where it lies', () => {
    const state = withItems(fight(), [ladder], [{ kind: 'chair', hitsLeft: 2 }, null]);
    place(state, 0, 640, 450);
    const after = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(rulesOf(after).held[0]).toEqual({ kind: 'chair', hitsLeft: 2 });
    expect(rulesOf(after).items).toEqual([ladder]);
  });

  it('does not pick up a table, or anything in the air', () => {
    const table: FloorItem = { id: 3, kind: 'table', x: 600, z: 450 };
    const onTable = withItems(fight(), [table]);
    place(onTable, 0, 600, 450);
    expect(rulesOf(stepMatch(onTable, [NO_INPUT, NO_INPUT])).items).toEqual([table]);
    const jumping = withItems(fight(), [chair]);
    place(jumping, 0, 600, 450);
    jumping.fighters[0].grounded = false;
    jumping.fighters[0].y = 80;
    jumping.fighters[0].action = 'jump';
    expect(rulesOf(stepMatch(jumping, [NO_INPUT, NO_INPUT])).items).toEqual([chair]);
  });

  it('gives a contested item to the closer fighter, and to nobody on a dead tie', () => {
    const closer = withItems(fight(), [chair]);
    place(closer, 0, 600 - 30, 450);
    place(closer, 1, 600 + 50, 450);
    expect(rulesOf(stepMatch(closer, [NO_INPUT, NO_INPUT])).held).toEqual([
      { kind: 'chair', hitsLeft: ITEM_HITS },
      null,
    ]);
    const tied = withItems(fight(), [chair]);
    place(tied, 0, 600 - 50, 450);
    place(tied, 1, 600 + 50, 450);
    expect(rulesOf(stepMatch(tied, [NO_INPUT, NO_INPUT])).held).toEqual([null, null]);
  });
});

describe('what items do', () => {
  /** Fighters in punch range and an item in hand; no shield and no passive scaling in the way. */
  function armed(item: HeldItem | null, gap = 90): MatchState {
    const state = withItems(fight(), [], [item, null]);
    place(state, 0, 700, 450);
    place(state, 1, 700 + gap, 450);
    state.fighters[1].passive.shieldHp = 0;
    return state;
  }

  it('makes a chair hit 40 percent harder for 3 hits, then it is gone', () => {
    expect(CHAIR_DAMAGE_BONUS_PCT).toBe(40);
    expect(ITEM_HITS).toBe(3);
    let state = armed({ kind: 'chair', hitsLeft: ITEM_HITS });
    const boosted = Math.trunc((PUNCH_DAMAGE * 140) / 100);
    for (let hit = 0; hit < ITEM_HITS; hit++) {
      const result = punchOnce(state);
      expect(result.damage).toBe(boosted);
      state = result.state;
      place(state, 0, 700, 450);
      place(state, 1, 790, 450);
    }
    expect(rulesOf(state).held[0]).toBeNull();
    expect(punchOnce(state).damage).toBe(PUNCH_DAMAGE);
  });

  it('makes a ladder reach 40 further for 3 hits, and no harder', () => {
    expect(LADDER_REACH_BONUS).toBe(40);
    const gap = PUNCH_REACH + FIGHTER_HALF_WIDTH + LADDER_REACH_BONUS - 5;
    expect(punchOnce(armed(null, gap)).damage).toBe(0);
    let state = armed({ kind: 'ladder', hitsLeft: ITEM_HITS }, gap);
    for (let hit = 0; hit < ITEM_HITS; hit++) {
      const result = punchOnce(state);
      expect(result.damage).toBe(PUNCH_DAMAGE);
      state = result.state;
      place(state, 0, 700, 450);
      place(state, 1, 700 + gap, 450);
    }
    expect(rulesOf(state).held[0]).toBeNull();
    expect(punchOnce(state).damage).toBe(0);
  });

  it('keeps the item through a whiff', () => {
    const state = armed({ kind: 'chair', hitsLeft: ITEM_HITS }, 500);
    expect(rulesOf(punchOnce(state).state).held[0]?.hitsLeft).toBe(ITEM_HITS);
  });
});

describe('tables', () => {
  /** A table just behind fighter 1 in the line of fighter 0's punch. */
  function tableBehind(offset = 110): MatchState {
    const table: FloorItem = { id: 9, kind: 'table', x: 790 + offset, z: 450 };
    const state = withItems(fight(), [table]);
    place(state, 0, 700, 450);
    place(state, 1, 790, 450);
    state.fighters[1].passive.shieldHp = 0;
    return state;
  }

  it('deals 100 to a fighter knocked into it, and breaks', () => {
    expect(TABLE_DAMAGE).toBe(100);
    const { state, damage } = punchOnce(tableBehind());
    expect(damage).toBe(PUNCH_DAMAGE + TABLE_DAMAGE);
    expect(rulesOf(state).items).toEqual([]);
  });

  it('reports the break once', () => {
    let state = stepMatch(tableBehind(), [PUNCH, NO_INPUT]);
    let breaks = 0;
    for (let i = 0; i < 40; i++) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      breaks += state.events.filter((event) => event.type === 'tableBreak').length;
    }
    expect(breaks).toBe(1);
  });

  it('ignores walking through it', () => {
    const table: FloorItem = { id: 9, kind: 'table', x: 800, z: 450 };
    const state = withItems(fight(), [table]);
    place(state, 0, 700, 450);
    place(state, 1, 1400, 450);
    const after = run(state, [{ ...NO_INPUT, right: true }, NO_INPUT], 40);
    expect(rulesOf(after).items).toEqual([table]);
    expect(after.fighters[0].health).toBe(MAX_HEALTH);
  });

  it('ignores a knock pointing away from it', () => {
    const table: FloorItem = { id: 9, kind: 'table', x: 700, z: 450 + 60 };
    const state = withItems(fight(), [table]);
    place(state, 0, 700, 450);
    place(state, 1, 790, 450);
    state.fighters[1].passive.shieldHp = 0;
    const { damage, state: after } = punchOnce(state);
    expect(damage).toBe(PUNCH_DAMAGE);
    expect(rulesOf(after).items).toEqual([table]);
  });

  it('ignores a blocked push', () => {
    let state = tableBehind();
    state = stepMatch(state, [NO_INPUT, { ...NO_INPUT, parry: true }]);
    for (let i = 0; i < 12; i++) {
      state = stepMatch(state, [
        { ...PUNCH, punch: i === 0 },
        { ...NO_INPUT, parry: true },
      ]);
    }
    expect(rulesOf(state).items).toHaveLength(1);
  });

  it('does not change a frozen input', () => {
    const state = deepFreeze(tableBehind());
    expect(() => stepMatch(state, [PUNCH, NO_INPUT])).not.toThrow();
  });
});

describe('table damage goes through the passive path', () => {
  /** A fighter of an id flying from a hit straight at a table right behind it. */
  function flying(id: string): MatchState {
    const start = skipIntro(createMatch({ fighterIds: ['palti', id], seed: SEED, rules: 'tlc' }));
    const table: FloorItem = { id: 9, kind: 'table', x: 900, z: 450 };
    const state = withItems({ ...start, rules: { ...rulesOf(start), ticksToSpawn: LONG_WAIT } }, [
      table,
    ]);
    place(state, 0, 400, 450);
    place(state, 1, 830, 450);
    const fighter = state.fighters[1];
    fighter.action = 'hitstun';
    fighter.actionTicks = 20;
    fighter.knockbackSpeed = 6;
    fighter.knockbackDirX = 1000;
    fighter.knockbackDirZ = 0;
    fighter.knockbackX = 6;
    fighter.knockbackZ = 0;
    return state;
  }

  it('trims it by Thick Skin and spends a ready armour, which is never a free pass', () => {
    const state = flying('gavel');
    expect(state.fighters[1].passive.armorCooldown).toBe(0);
    const after = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.fighters[1].health - after.fighters[1].health).toBe(85);
    expect(after.fighters[1].passive.armorCooldown).toBeGreaterThan(0);
    expect(rulesOf(after).items).toEqual([]);
  });

  it('trims it by Thick Skin with the armour already spent', () => {
    const state = flying('gavel');
    state.fighters[1].passive.armorCooldown = 200;
    const after = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.fighters[1].health - after.fighters[1].health).toBe(85);
    expect(after.fighters[1].action).toBe('hitstun');
  });

  it('soaks it into a Firewall shield first', () => {
    const state = flying('cyber');
    const after = stepMatch(state, [NO_INPUT, NO_INPUT]);
    const shield = state.fighters[1].passive.shieldHp;
    expect(after.fighters[1].passive.shieldHp).toBe(0);
    expect(state.fighters[1].health - after.fighters[1].health).toBe(TABLE_DAMAGE - shield);
    expect(after.fighters[1].passive.shieldCooldown).toBeGreaterThan(0);
  });

  it('pays super meter to the other fighter and to the one it hurt', () => {
    const state = flying('kejri');
    const after = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(after.fighters[0].super).toBeGreaterThan(state.fighters[0].super);
    expect(after.fighters[1].super).toBeGreaterThan(state.fighters[1].super);
  });
});

describe('where items land', () => {
  /** World units from an item's centre to the edge of a table's ring, the widest thing drawn. */
  const WIDEST_EXTENT = 100;

  it('puts every item, ring and all, fully on the floor', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      let state = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed, rules: 'tlc' }));
      for (let tick = 0; tick < ITEM_SPAWN_INTERVAL_TICKS * ITEM_FLOOR_CAP; tick++) {
        state = stepMatch(state, [NO_INPUT, NO_INPUT]);
        for (const { x, z } of rulesOf(state).items) {
          expect(x - WIDEST_EXTENT).toBeGreaterThanOrEqual(0);
          expect(x + WIDEST_EXTENT).toBeLessThanOrEqual(ARENA_WIDTH);
          expect(z - WIDEST_EXTENT).toBeGreaterThanOrEqual(0);
          expect(z + WIDEST_EXTENT).toBeLessThanOrEqual(ARENA_DEPTH);
        }
      }
    }
  });
});

describe('the AI and items', () => {
  /** How many of the seeds a tier fetches an item from across the floor within its time. */
  function fetches(tier: keyof typeof DIFFICULTIES): number {
    let fetched = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const item: FloorItem = { id: 1, kind: 'chair', x: 1200, z: 200 };
      let state = withItems(fight(), [item]);
      place(state, 0, 700, 700);
      place(state, 1, 800, 600);
      let memory = createAiMemory(seed);
      for (let tick = 0; tick < 180; tick++) {
        const decision = decideAi(state, 1, DIFFICULTIES[tier], memory);
        memory = decision.memory;
        state = stepMatch(state, [NO_INPUT, decision.input]);
      }
      if (rulesOf(state).held[1] !== null) fetched += 1;
    }
    return fetched;
  }

  it('goes for items more on higher tiers', () => {
    const pm = fetches('pm');
    const panchayat = fetches('panchayat');
    expect(pm).toBeGreaterThanOrEqual(8);
    expect(pm).toBeGreaterThan(panchayat);
  });
});
