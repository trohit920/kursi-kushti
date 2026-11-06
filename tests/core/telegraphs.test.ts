import { describe, expect, it } from 'vitest';
import {
  ARENA_WIDTH,
  MAX_HEALTH,
  PERFECT_BLOCK_WINDOW_TICKS,
  ROUND_END_TICKS,
  SPECIAL_MAX,
  SPECIAL_ZONE_HALF_DEPTH,
  START_Z,
  SUPER_MAX,
  ZONE_MAX_HIT_Y,
} from '../../src/core/constants';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type GameEvent, type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const SPECIAL_MOVE = getMove('mody_special');
const SUPER_MOVE = getMove('mody_super');
const PUNCH_MOVE = getMove('punch');
const SPECIAL: InputFrame = { ...NO_INPUT, special: true };
const SUPER: InputFrame = { ...NO_INPUT, super: true };
const PARRY: InputFrame = { ...NO_INPUT, parry: true };
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const JUMP: InputFrame = { ...NO_INPUT, jump: true };
const RIGHT: InputFrame = { ...NO_INPUT, right: true };
const ATTACKER_X = 500;
const IN_ZONE_X = 800;
const NEAR_X = 580;
const FIGHT_HEALTH = MAX_HEALTH;
const MAX_TICKS = 200;
const JUMP_LEAD = 14;

/** Fresh fight with both meters full, fighter 0 at ATTACKER_X and fighter 1 at the given x. */
function readyFight(defenderX: number): MatchState {
  const base = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
  // Mechanics under test predate Firewall Patch; start with the shield spent so damage is unabsorbed.
  base.fighters[1].passive.shieldHp = 0;
  base.fighters[0].x = ATTACKER_X;
  base.fighters[1].x = defenderX;
  base.fighters[0].special = SPECIAL_MAX;
  base.fighters[0].super = SUPER_MAX;
  return base;
}

/** Steps with the given inputs until an event of the type appears; returns the state and events seen. */
function runUntil(
  start: MatchState,
  inputsAt: (tick: number) => [InputFrame, InputFrame],
  stop: (events: GameEvent[]) => boolean,
): { state: MatchState; events: GameEvent[]; ticks: number } {
  let state = start;
  const events: GameEvent[] = [];
  for (let tick = 0; tick < MAX_TICKS; tick++) {
    state = stepMatch(state, inputsAt(tick));
    events.push(...state.events);
    if (stop(events)) return { state, events, ticks: tick + 1 };
  }
  return { state, events, ticks: MAX_TICKS };
}

/** Starts fighter 0's move on the first tick, then plays defender inputs by tick until time is up. */
function playMove(
  start: MatchState,
  button: InputFrame,
  defenderAt: (tick: number) => InputFrame,
  totalTicks: number,
): { state: MatchState; events: GameEvent[] } {
  let state = start;
  const events: GameEvent[] = [];
  for (let tick = 0; tick < totalTicks; tick++) {
    state = stepMatch(state, [tick === 0 ? button : NO_INPUT, defenderAt(tick)]);
    events.push(...state.events);
  }
  return { state, events };
}

const NEVER = (): InputFrame => NO_INPUT;
const ACTIVE_END = (move: typeof SPECIAL_MOVE): number => move.startup + move.active;

describe('move definitions', () => {
  it('uses the specified special and super values', () => {
    expect(SPECIAL_MOVE).toMatchObject({
      kind: 'special',
      startup: 30,
      active: 6,
      recovery: 20,
      damage: 120,
      hitstun: 30,
      blockstun: 20,
      knockback: 16,
      guardBreak: true,
      zone: { offset: 40, width: 300 },
    });
    expect(SUPER_MOVE).toMatchObject({
      kind: 'super',
      startup: 60,
      active: 8,
      recovery: 30,
      damage: 750,
      hitstun: 45,
      blockstun: 30,
      knockback: 24,
      guardBreak: true,
      zone: { offset: -100, width: 700 },
    });
    expect(ZONE_MAX_HIT_Y).toBe(120);
    expect(getMove('cyber_special').zone).not.toBeNull();
    expect(getMove('cyber_super').zone).not.toBeNull();
  });
});

describe('starting a special', () => {
  it('starts with a full meter, empties it and announces the move and its zone', () => {
    const next = stepMatch(readyFight(IN_ZONE_X), [SPECIAL, NO_INPUT]);
    const attacker = next.fighters[0];
    expect(attacker.action).toBe('attack');
    expect(attacker.attack?.moveId).toBe('mody_special');
    expect(attacker.special).toBe(0);
    expect(attacker.super).toBe(SUPER_MAX);
    const types = next.events.map((event) => event.type);
    expect(types).toContain('specialStart');
    expect(types).toContain('telegraph');
  });

  it('does not start below the meter requirement', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[0].special = SPECIAL_MAX - 3;
    const next = stepMatch(state, [SPECIAL, NO_INPUT]);
    expect(next.fighters[0].attack).toBeNull();
    expect(next.telegraphs).toEqual([]);
  });

  it('does not start in the air', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[0].grounded = false;
    state.fighters[0].y = 100;
    state.fighters[0].velocityY = 5;
    const next = stepMatch(state, [SPECIAL, NO_INPUT]);
    expect(next.fighters[0].attack).toBeNull();
    expect(next.fighters[0].special).toBe(SPECIAL_MAX);
  });

  it('does not start in hitstun', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[0].action = 'hitstun';
    state.fighters[0].actionTicks = 10;
    const next = stepMatch(state, [SPECIAL, NO_INPUT]);
    expect(next.fighters[0].attack).toBeNull();
    expect(next.fighters[0].special).toBe(SPECIAL_MAX);
  });

  it('does nothing while parry is held', () => {
    const state = readyFight(IN_ZONE_X);
    const next = stepMatch(state, [{ ...SPECIAL, parry: true }, NO_INPUT]);
    expect(next.fighters[0].attack).toBeNull();
    expect(next.fighters[0].action).toBe('block');
    expect(next.fighters[0].special).toBe(SPECIAL_MAX);
  });

  it('does not start while in blockstun', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[0].action = 'blockstun';
    state.fighters[0].actionTicks = 10;
    const next = stepMatch(state, [SPECIAL, NO_INPUT]);
    expect(next.fighters[0].attack).toBeNull();
  });

  it('does not chain out of an attack', () => {
    const state = readyFight(NEAR_X);
    const punching = run(state, [PUNCH, NO_INPUT], 1);
    const next = stepMatch(punching, [SPECIAL, NO_INPUT]);
    expect(next.fighters[0].attack?.moveId).toBe('punch');
    expect(next.fighters[0].special).toBe(SPECIAL_MAX);
  });
});

describe('starting a super', () => {
  it('starts at the full super meter, empties it and announces itself', () => {
    const next = stepMatch(readyFight(IN_ZONE_X), [SUPER, NO_INPUT]);
    expect(next.fighters[0].attack?.moveId).toBe('mody_super');
    expect(next.fighters[0].super).toBe(0);
    expect(next.fighters[0].special).toBe(SPECIAL_MAX);
    expect(next.events.map((event) => event.type)).toContain('superStart');
  });

  it.each([
    [
      'below the meter requirement',
      (s: MatchState) => {
        s.fighters[0].super = SUPER_MAX - 1;
      },
    ],
    [
      'in the air',
      (s: MatchState) => {
        s.fighters[0].grounded = false;
      },
    ],
    [
      'in hitstun',
      (s: MatchState) => {
        s.fighters[0].action = 'hitstun';
        s.fighters[0].actionTicks = 10;
      },
    ],
  ])('does not start %s', (_label, mutate) => {
    const state = readyFight(IN_ZONE_X);
    mutate(state);
    const next = stepMatch(state, [SUPER, NO_INPUT]);
    expect(next.fighters[0].attack).toBeNull();
    expect(next.telegraphs).toEqual([]);
  });

  it('wins over a special pressed on the same tick when ready', () => {
    const next = stepMatch(readyFight(IN_ZONE_X), [{ ...SPECIAL, super: true }, NO_INPUT]);
    expect(next.fighters[0].attack?.moveId).toBe('mody_super');
    expect(next.fighters[0].special).toBe(SPECIAL_MAX);
  });

  it('falls back to the special when the super is not ready', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[0].super = 0;
    const next = stepMatch(state, [{ ...SPECIAL, super: true }, NO_INPUT]);
    expect(next.fighters[0].attack?.moveId).toBe('mody_special');
  });
});

describe('ground warning', () => {
  it('is fixed at start, uses absolute ticks and clears after the active frames', () => {
    const start = stepMatch(readyFight(IN_ZONE_X), [SPECIAL, NO_INPUT]);
    const [telegraph] = start.telegraphs;
    expect(telegraph).toEqual({
      owner: 0,
      moveId: 'mody_special',
      originX: ATTACKER_X,
      originZ: START_Z,
      dirX: 1000,
      dirZ: 0,
      near: 40,
      far: 40 + 300,
      halfDepth: SPECIAL_ZONE_HALF_DEPTH,
      x0: ATTACKER_X + 40,
      x1: ATTACKER_X + 40 + 300,
      activeTick: start.tick + SPECIAL_MOVE.startup,
      endTick: start.tick + ACTIVE_END(SPECIAL_MOVE),
    });
    const moved = { ...start, fighters: structuredClone(start.fighters) };
    moved.fighters[0].x = 100;
    let state = moved;
    while (state.tick < (telegraph?.endTick ?? 0) - 1) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      expect(state.telegraphs).toEqual(start.telegraphs);
    }
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.telegraphs).toEqual([]);
  });

  it('mirrors for a fighter facing left', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[0].x = 1000;
    state.fighters[0].facing = -1;
    state.fighters[1].x = 700;
    state.fighters[1].facing = 1;
    const next = stepMatch(state, [SPECIAL, NO_INPUT]);
    expect(next.telegraphs[0]).toMatchObject({ x0: 1000 - 40 - 300, x1: 1000 - 40 });
  });

  it('is clipped to the arena', () => {
    const near = readyFight(IN_ZONE_X);
    near.fighters[0].x = 1500;
    near.fighters[1].x = 1560;
    const right = stepMatch(near, [SPECIAL, NO_INPUT]);
    expect(right.telegraphs[0]).toMatchObject({ x0: 1540, x1: ARENA_WIDTH });
    const edge = readyFight(IN_ZONE_X);
    edge.fighters[0].x = 60;
    edge.fighters[1].x = 900;
    const left = stepMatch(edge, [SUPER, NO_INPUT]);
    expect(left.telegraphs[0]).toMatchObject({ x0: 0, x1: 60 + 600 });
  });

  it('is cleared when a new round starts', () => {
    const state = readyFight(IN_ZONE_X);
    state.phase = 'roundEnd';
    state.phaseTicks = ROUND_END_TICKS - 1;
    state.telegraphs = [
      {
        owner: 0,
        moveId: 'mody_special',
        originX: 0,
        originZ: START_Z,
        dirX: 1000,
        dirZ: 0,
        near: 0,
        far: 100,
        halfDepth: SPECIAL_ZONE_HALF_DEPTH,
        x0: 0,
        x1: 100,
        activeTick: 1,
        endTick: 999999,
      },
    ];
    const next = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(next.phase).toBe('intro');
    expect(next.telegraphs).toEqual([]);
  });
});

describe('zone damage', () => {
  const TOTAL = ACTIVE_END(SPECIAL_MOVE) + 2;

  it('hits a defender standing in the zone for 120', () => {
    const { state, events } = playMove(readyFight(IN_ZONE_X), SPECIAL, NEVER, TOTAL);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - SPECIAL_MOVE.damage);
    expect(events.filter((event) => event.type === 'hit')).toHaveLength(1);
    expect(state.fighters[1].action).toBe('hitstun');
  });

  it('hits even after the attacker has been moved away from the zone', () => {
    let state = stepMatch(readyFight(IN_ZONE_X), [SPECIAL, NO_INPUT]);
    state.fighters[0].x = 100;
    state = run(state, [NO_INPUT, NO_INPUT], TOTAL);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - SPECIAL_MOVE.damage);
  });

  it('misses a defender who walks out of the zone first', () => {
    const { state } = playMove(readyFight(IN_ZONE_X), SPECIAL, () => RIGHT, TOTAL);
    expect(state.fighters[1].x).toBeGreaterThan(ATTACKER_X + 340 + 40);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH);
  });

  it('misses a defender who is above the height limit during the active frames', () => {
    const jumpAt = (tick: number): InputFrame =>
      tick === SPECIAL_MOVE.startup - JUMP_LEAD ? JUMP : NO_INPUT;
    let state = readyFight(IN_ZONE_X);
    let lowestActiveY = Number.POSITIVE_INFINITY;
    for (let tick = 0; tick < TOTAL; tick++) {
      state = stepMatch(state, [tick === 0 ? SPECIAL : NO_INPUT, jumpAt(tick)]);
      if (tick >= SPECIAL_MOVE.startup && tick < ACTIVE_END(SPECIAL_MOVE)) {
        lowestActiveY = Math.min(lowestActiveY, state.fighters[1].y);
      }
    }
    expect(lowestActiveY).toBeGreaterThanOrEqual(ZONE_MAX_HIT_Y);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH);
  });

  it('breaks a held block and deals full damage', () => {
    const { state, events } = playMove(readyFight(IN_ZONE_X), SPECIAL, () => PARRY, TOTAL);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - SPECIAL_MOVE.damage);
    expect(events.some((event) => event.type === 'guardBreak')).toBe(true);
  });

  it('is negated by a perfect block on the active frame', () => {
    const pressAt = SPECIAL_MOVE.startup - PERFECT_BLOCK_WINDOW_TICKS;
    const defender = (tick: number): InputFrame => (tick >= pressAt ? PARRY : NO_INPUT);
    const { state, events } = playMove(readyFight(IN_ZONE_X), SPECIAL, defender, TOTAL);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH);
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(true);
    expect(state.fighters[0].action).toBe('hitstun');
    expect(state.fighters[0].attack).toBeNull();
  });
});

describe('interrupting and armour', () => {
  it('removes the telegraph when a special is hit during startup, keeping the meter spent', () => {
    let state = readyFight(NEAR_X);
    const punchTicks = PUNCH_MOVE.startup + 2;
    for (let tick = 0; tick < punchTicks; tick++) {
      state = stepMatch(state, [tick === 0 ? SPECIAL : NO_INPUT, tick === 0 ? PUNCH : NO_INPUT]);
    }
    expect(state.fighters[0].action).toBe('hitstun');
    expect(state.fighters[0].attack).toBeNull();
    expect(state.fighters[0].special).toBeLessThan(SPECIAL_MAX / 2);
    expect(state.telegraphs).toEqual([]);
  });

  it('lets a super take a hit during startup without being cancelled or pushed', () => {
    let state = readyFight(NEAR_X);
    const punchTicks = PUNCH_MOVE.startup + 2;
    for (let tick = 0; tick < punchTicks; tick++) {
      state = stepMatch(state, [tick === 0 ? SUPER : NO_INPUT, tick === 0 ? PUNCH : NO_INPUT]);
    }
    const attacker = state.fighters[0];
    expect(attacker.health).toBe(FIGHT_HEALTH - PUNCH_MOVE.damage);
    expect(attacker.action).toBe('attack');
    expect(attacker.attack?.moveId).toBe('mody_super');
    expect(attacker.knockbackX).toBe(0);
    expect(attacker.x).toBe(ATTACKER_X);
    expect(state.telegraphs).toHaveLength(1);
  });

  it('then lands the super for 750 on the opponent', () => {
    const totalTicks = ACTIVE_END(SUPER_MOVE) + 2;
    const { state } = playMove(
      readyFight(NEAR_X),
      SUPER,
      (t) => (t === 0 ? PUNCH : NO_INPUT),
      totalTicks,
    );
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - SUPER_MOVE.damage);
    expect(state.fighters[0].health).toBe(FIGHT_HEALTH - PUNCH_MOVE.damage);
  });

  it('is negated by a perfect block during the active frame', () => {
    const pressAt = SUPER_MOVE.startup - PERFECT_BLOCK_WINDOW_TICKS;
    const defender = (tick: number): InputFrame => (tick >= pressAt ? PARRY : NO_INPUT);
    const { state, events } = playMove(
      readyFight(IN_ZONE_X),
      SUPER,
      defender,
      ACTIVE_END(SUPER_MOVE) + 2,
    );
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH);
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(true);
    expect(state.fighters[0].action).toBe('hitstun');
    expect(state.fighters[0].actionTicks).toBeGreaterThan(0);
  });
});

describe('zone edge cases and round end', () => {
  it('gives a mirrored super the span [x - 600, x + 100]', () => {
    const state = readyFight(700);
    state.fighters[0].x = 1000;
    state.fighters[0].facing = -1;
    const next = stepMatch(state, [SUPER, NO_INPUT]);
    expect(next.telegraphs[0]).toMatchObject({ x0: 1000 - 600, x1: 1000 + 100 });
  });

  it('lands a clipped zone on a defender standing at the wall', () => {
    const state = readyFight(1560);
    state.fighters[0].x = 1500;
    const { state: after } = playMove(state, SPECIAL, NEVER, ACTIVE_END(SPECIAL_MOVE) + 2);
    expect(after.fighters[1].health).toBe(FIGHT_HEALTH - SPECIAL_MOVE.damage);
  });

  it('clears telegraphs when a zone hit knocks the defender out', () => {
    const state = readyFight(IN_ZONE_X);
    state.fighters[1].health = SPECIAL_MOVE.damage;
    const { state: after } = playMove(state, SPECIAL, NEVER, ACTIVE_END(SPECIAL_MOVE) + 2);
    expect(after.phase).toBe('roundEnd');
    expect(after.telegraphs).toEqual([]);
  });

  it('clears telegraphs when the clock runs out with a zone live', () => {
    let state = stepMatch(readyFight(IN_ZONE_X), [SPECIAL, NO_INPUT]);
    expect(state.telegraphs).toHaveLength(1);
    state.roundTicksLeft = 2;
    state = run(state, [NO_INPUT, NO_INPUT], 2);
    expect(state.phase).toBe('roundEnd');
    expect(state.telegraphs).toEqual([]);
  });
});

describe('purity and timing', () => {
  it('does not mutate a frozen input state and replays identically', () => {
    const frozen = deepFreeze(stepMatch(readyFight(IN_ZONE_X), [SPECIAL, NO_INPUT]));
    const first = stepMatch(frozen, [NO_INPUT, NO_INPUT]);
    const second = stepMatch(frozen, [NO_INPUT, NO_INPUT]);
    expect(first).toEqual(second);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it('lands a special on the first active tick', () => {
    const result = runUntil(
      readyFight(IN_ZONE_X),
      (tick) => [tick === 0 ? SPECIAL : NO_INPUT, NO_INPUT],
      (events) => events.some((event) => event.type === 'hit'),
    );
    expect(result.ticks).toBe(SPECIAL_MOVE.startup + 1);
  });
});
