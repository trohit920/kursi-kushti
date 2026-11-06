/** Free movement on the floor: walking, the walls, lock-on and the circles that keep fighters apart. */

import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES } from '../../src/core/ai/difficulty';
import {
  ARENA_DEPTH,
  ARENA_WIDTH,
  FIGHTER_HALF_WIDTH,
  RED_TAPE_SLOW_PCT,
  START_Z,
  WALK_SPEED,
} from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { createMatch, stepMatch } from '../../src/core/match';
import { randomInt } from '../../src/core/rng';
import { type FighterDef, type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const UP: InputFrame = { ...NO_INPUT, up: true };
const DOWN: InputFrame = { ...NO_INPUT, down: true };
const RIGHT: InputFrame = { ...NO_INPUT, right: true };
const LEFT: InputFrame = { ...NO_INPUT, left: true };
const DOWN_RIGHT: InputFrame = { ...NO_INPUT, down: true, right: true };
const UP_LEFT: InputFrame = { ...NO_INPUT, up: true, left: true };
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const WALK_TICKS = 10;
const LONG_TICKS = 400;
const DIAGONAL_WALK_SPEED = 4;
const MIN_DISTANCE = 2 * FIGHTER_HALF_WIDTH;

/** Fresh fight with the fighters at the given floor positions. */
function fightAt(
  [x0, z0]: [number, number],
  [x1, z1]: [number, number],
  ids: [string, string] = ['mody', 'cyber'],
  walkSpeed?: number,
): MatchState {
  const defs: [FighterDef, FighterDef] | undefined =
    walkSpeed === undefined
      ? undefined
      : [
          { ...getFighterDef(ids[0]), walkSpeed },
          { ...getFighterDef(ids[1]), walkSpeed },
        ];
  const state = skipIntro(createMatch({ fighterIds: ids, seed: SEED, defs }));
  state.fighters[0].x = x0;
  state.fighters[0].z = z0;
  state.fighters[1].x = x1;
  state.fighters[1].z = z1;
  return state;
}

/** Squared distance between the two fighters on the floor. */
function distanceSquared(state: MatchState): number {
  const [first, second] = state.fighters;
  return (first.x - second.x) ** 2 + (first.z - second.z) ** 2;
}

describe('starting state', () => {
  it('starts on the middle line, facing along x', () => {
    const state = createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED });
    expect(START_Z).toBe(ARENA_DEPTH / 2);
    expect(state.fighters.map((fighter) => fighter.z)).toEqual([START_Z, START_Z]);
    expect(state.fighters.map((fighter) => fighter.facingX)).toEqual([1000, -1000]);
    expect(state.fighters.map((fighter) => fighter.facingZ)).toEqual([0, 0]);
    expect(NO_INPUT.up).toBe(false);
    expect(NO_INPUT.down).toBe(false);
  });

  it('returns to the middle line for the next round', () => {
    const state = fightAt([500, 100], [1100, 800]);
    state.phase = 'roundEnd';
    state.phaseTicks = 149;
    const next = stepMatch(state, IDLE);
    expect(next.phase).toBe('intro');
    expect(next.fighters.map((fighter) => fighter.z)).toEqual([START_Z, START_Z]);
  });
});

describe('walking', () => {
  it('walks into the depth at walking speed, up lowering z and down raising it', () => {
    const start = fightAt([500, 450], [1100, 450]);
    const down = run(start, [DOWN, NO_INPUT], WALK_TICKS);
    expect(down.fighters[0].z).toBe(450 + WALK_TICKS * WALK_SPEED);
    expect(down.fighters[0].x).toBe(500);
    expect(down.fighters[0].action).toBe('walk');
    const up = run(start, [UP, NO_INPUT], WALK_TICKS);
    expect(up.fighters[0].z).toBe(450 - WALK_TICKS * WALK_SPEED);
  });

  it('cancels up against down', () => {
    const both: InputFrame = { ...NO_INPUT, up: true, down: true };
    const state = run(fightAt([500, 450], [1100, 450]), [both, NO_INPUT], WALK_TICKS);
    expect(state.fighters[0].z).toBe(450);
    expect(state.fighters[0].action).toBe('idle');
  });

  it('walks a diagonal at 707 per thousand of the speed on each axis, never faster than straight', () => {
    const state = run(fightAt([500, 450], [1100, 450]), [DOWN_RIGHT, NO_INPUT], WALK_TICKS);
    const fighter = state.fighters[0];
    expect(fighter.x).toBe(500 + WALK_TICKS * DIAGONAL_WALK_SPEED);
    expect(fighter.z).toBe(450 + WALK_TICKS * DIAGONAL_WALK_SPEED);
    expect(fighter.velocityX ** 2 + fighter.velocityZ ** 2).toBeLessThanOrEqual(WALK_SPEED ** 2);
  });

  it.each([
    ['gavel', 5, 3],
    ['mody', 6, 4],
    ['rahool', 7, 4],
  ])('%s walks %d straight and %d per axis on a diagonal', (id, straight, diagonal) => {
    const start = fightAt([500, 450], [1100, 450], [id, 'cyber']);
    expect(stepMatch(start, [DOWN, NO_INPUT]).fighters[0].velocityZ).toBe(straight);
    const moved = stepMatch(start, [UP_LEFT, NO_INPUT]).fighters[0];
    expect(moved.velocityX).toBe(-diagonal);
    expect(moved.velocityZ).toBe(-diagonal);
  });

  it('applies the Red Tape slow on the depth axis too', () => {
    const start = fightAt([500, 450], [1100, 450]);
    start.fighters[0].passive.slowTicks = 60;
    const slowed = Math.trunc((WALK_SPEED * (100 - RED_TAPE_SLOW_PCT)) / 100);
    expect(stepMatch(start, [DOWN, NO_INPUT]).fighters[0].velocityZ).toBe(slowed);
  });

  it('stops on both axes while parrying, attacking or in stun', () => {
    const start = fightAt([500, 450], [1100, 450]);
    const parry: InputFrame = { ...DOWN_RIGHT, parry: true };
    const parrying = stepMatch(start, [parry, NO_INPUT]).fighters[0];
    expect([parrying.velocityX, parrying.velocityZ, parrying.x, parrying.z]).toEqual([
      0, 0, 500, 450,
    ]);
    const attack: InputFrame = { ...DOWN_RIGHT, punch: true };
    const attacking = stepMatch(start, [attack, NO_INPUT]).fighters[0];
    expect([attacking.velocityX, attacking.velocityZ, attacking.z]).toEqual([0, 0, 450]);
    const stunned = fightAt([500, 450], [1100, 450]);
    stunned.fighters[0].action = 'hitstun';
    stunned.fighters[0].actionTicks = 10;
    const inStun = stepMatch(stunned, [DOWN_RIGHT, NO_INPUT]).fighters[0];
    expect([inStun.velocityX, inStun.velocityZ, inStun.x, inStun.z]).toEqual([0, 0, 500, 450]);
  });

  it('keeps full control on both axes in the air, and jumping does not change depth by itself', () => {
    const jump: InputFrame = { ...NO_INPUT, jump: true };
    const up = stepMatch(fightAt([500, 450], [1100, 450]), [jump, NO_INPUT]);
    expect(up.fighters[0].z).toBe(450);
    const drifted = run(up, [{ ...DOWN_RIGHT, jump: true }, NO_INPUT], WALK_TICKS);
    expect(drifted.fighters[0].grounded).toBe(false);
    expect(drifted.fighters[0].x).toBe(500 + WALK_TICKS * DIAGONAL_WALK_SPEED);
    expect(drifted.fighters[0].z).toBe(450 + WALK_TICKS * DIAGONAL_WALK_SPEED);
  });

  it('stays in the arena on both axes', () => {
    const start = fightAt([500, 450], [1100, 450]);
    const low = run(start, [UP_LEFT, DOWN_RIGHT], LONG_TICKS);
    expect([low.fighters[0].x, low.fighters[0].z]).toEqual([
      FIGHTER_HALF_WIDTH,
      FIGHTER_HALF_WIDTH,
    ]);
    expect([low.fighters[1].x, low.fighters[1].z]).toEqual([
      ARENA_WIDTH - FIGHTER_HALF_WIDTH,
      ARENA_DEPTH - FIGHTER_HALF_WIDTH,
    ]);
  });

  it('holds depth still through the round end', () => {
    const start = fightAt([500, 300], [1100, 300]);
    start.fighters[1].health = 0;
    const ended = stepMatch(start, [DOWN, NO_INPUT]);
    const settled = run(ended, [DOWN, NO_INPUT], 100);
    expect(settled.fighters[0].velocityZ).toBe(0);
    expect(settled.fighters[0].z).toBe(ended.fighters[0].z);
  });

  it('steps a frozen state and stays JSON-serialisable', () => {
    const frozen = deepFreeze(fightAt([500, 300], [1100, 700]));
    const next = stepMatch(frozen, [DOWN_RIGHT, UP_LEFT]);
    expect(next).toEqual(JSON.parse(JSON.stringify(next)));
    expect(frozen.fighters[0].z).toBe(300);
  });
});

describe('lock-on', () => {
  it('turns toward the opponent every tick while free', () => {
    const start = fightAt([500, 450], [800, 850]);
    const next = stepMatch(start, IDLE);
    expect([next.fighters[0].facingX, next.fighters[0].facingZ]).toEqual([600, 800]);
    expect([next.fighters[1].facingX, next.fighters[1].facingZ]).toEqual([-600, -800]);
    expect(next.fighters.map((fighter) => fighter.facing)).toEqual([1, -1]);
  });

  it('holds during an attack and turns again when it ends', () => {
    const start = fightAt([500, 450], [800, 450]);
    const started = stepMatch(start, [{ ...NO_INPUT, punch: true }, NO_INPUT]);
    const attack = started.fighters[0].attack;
    expect([attack?.dirX, attack?.dirZ]).toEqual([1000, 0]);
    started.fighters[1].z = 850;
    const during = stepMatch(started, IDLE);
    expect([during.fighters[0].facingX, during.fighters[0].facingZ]).toEqual([1000, 0]);
    expect([during.fighters[0].attack?.dirX, during.fighters[0].attack?.dirZ]).toEqual([1000, 0]);
    const after = run(during, IDLE, 20);
    expect(after.fighters[0].attack).toBeNull();
    expect([after.fighters[0].facingX, after.fighters[0].facingZ]).toEqual([600, 800]);
  });

  it('holds in stun, and turns again when free', () => {
    const start = fightAt([500, 450], [800, 850]);
    start.fighters[0].action = 'hitstun';
    start.fighters[0].actionTicks = 5;
    const stunned = stepMatch(start, IDLE);
    expect([stunned.fighters[0].facingX, stunned.fighters[0].facingZ]).toEqual([1000, 0]);
    const free = run(stunned, IDLE, 5);
    expect([free.fighters[0].facingX, free.fighters[0].facingZ]).toEqual([600, 800]);
  });

  it('keeps turning while blocking', () => {
    const start = fightAt([500, 450], [800, 850]);
    const next = stepMatch(start, [{ ...NO_INPUT, parry: true }, NO_INPUT]);
    expect(next.fighters[0].action).toBe('block');
    expect([next.fighters[0].facingX, next.fighters[0].facingZ]).toEqual([600, 800]);
  });

  it('aims a new attack at the opponent even straight out of stun', () => {
    const start = fightAt([500, 450], [800, 850]);
    start.fighters[0].action = 'hitstun';
    start.fighters[0].actionTicks = 1;
    const next = stepMatch(start, [{ ...NO_INPUT, punch: true }, NO_INPUT]);
    const attack = next.fighters[0].attack;
    expect([attack?.dirX, attack?.dirZ]).toEqual([600, 800]);
  });

  it('keeps the previous direction when the positions coincide', () => {
    const start = fightAt([500, 450], [800, 850]);
    const turned = stepMatch(start, IDLE);
    turned.fighters[1].x = turned.fighters[0].x;
    turned.fighters[1].z = turned.fighters[0].z;
    turned.fighters[1].y = 200;
    turned.fighters[1].grounded = false;
    turned.fighters[1].velocityY = 1;
    const next = stepMatch(turned, IDLE);
    expect([next.fighters[0].facingX, next.fighters[0].facingZ]).toEqual([600, 800]);
    expect(next.fighters[0].facing).toBe(1);
  });

  it('keeps the side-view facing when the opponent is straight along depth', () => {
    const start = fightAt([500, 100], [500, 700]);
    start.fighters[0].facing = 1;
    start.fighters[1].facing = -1;
    const next = stepMatch(start, IDLE);
    expect([next.fighters[0].facingX, next.fighters[0].facingZ]).toEqual([0, 1000]);
    expect(next.fighters.map((fighter) => fighter.facing)).toEqual([1, -1]);
  });
});

describe('separation', () => {
  it('keeps circles apart when walking into each other off-axis', () => {
    let state = fightAt([500, 400], [700, 440]);
    for (let tick = 0; tick < LONG_TICKS; tick++) {
      state = stepMatch(state, [RIGHT, LEFT]);
      expect(distanceSquared(state)).toBeGreaterThanOrEqual(MIN_DISTANCE ** 2);
    }
  });

  it('pushes along the line between the fighters, each taking half', () => {
    const next = stepMatch(fightAt([800, 450], [830, 490]), IDLE);
    const [first, second] = next.fighters;
    expect(distanceSquared(next)).toBeGreaterThanOrEqual(MIN_DISTANCE ** 2);
    expect(distanceSquared(next)).toBeLessThan((MIN_DISTANCE + 3) ** 2);
    expect(first.x + second.x).toBe(800 + 830);
    expect(first.z + second.z).toBe(450 + 490);
    const ratio = Math.abs(second.z - first.z) * 30;
    expect(Math.abs(ratio - Math.abs(second.x - first.x) * 40)).toBeLessThanOrEqual(120);
  });

  it('falls back to the x axis when the fighters exactly coincide', () => {
    const next = stepMatch(fightAt([800, 450], [800, 450]), IDLE);
    expect([next.fighters[0].x, next.fighters[1].x]).toEqual([760, 840]);
    expect([next.fighters[0].z, next.fighters[1].z]).toEqual([450, 450]);
  });

  it('pushes straight along depth when x matches', () => {
    const next = stepMatch(fightAt([800, 450], [800, 470]), IDLE);
    expect([next.fighters[0].x, next.fighters[1].x]).toEqual([800, 800]);
    expect(next.fighters[1].z - next.fighters[0].z).toBeGreaterThanOrEqual(MIN_DISTANCE);
  });

  it('leaves airborne fighters alone', () => {
    const start = fightAt([800, 450], [810, 460]);
    start.fighters[1].grounded = false;
    start.fighters[1].y = 200;
    const next = stepMatch(start, IDLE);
    expect(next.fighters[0].x).toBe(800);
    expect(next.fighters[0].z).toBe(450);
  });

  it.each([
    ['low corner', 40, 40, 60, 70, UP_LEFT],
    ['high corner', 1560, 860, 1540, 830, DOWN_RIGHT],
    ['side wall', 40, 450, 80, 470, LEFT],
    ['back wall', 800, 40, 830, 80, UP],
    ['back wall with an exact x tie, speed 5', 800, 40, 800, 90, UP, 5],
    ['back wall with an exact x tie, speed 6', 800, 40, 800, 90, UP, 6],
    ['back wall with an exact x tie, speed 7', 800, 40, 800, 90, UP, 7],
    ['front wall with an exact x tie, speed 5', 800, 860, 800, 810, DOWN, 5],
    ['front wall with an exact x tie, speed 7', 800, 860, 800, 810, DOWN, 7],
  ] as Array<[string, number, number, number, number, InputFrame, number?]>)(
    'holds the pair still with no overlap against the %s',
    (_label, x0, z0, x1, z1, input, speed) => {
      let state = fightAt([x0, z0], [x1, z1], ['mody', 'cyber'], speed);
      const settledFrom = 60;
      let positions = '';
      for (let tick = 0; tick < 2 * settledFrom; tick++) {
        state = stepMatch(state, [input, input]);
        const [first, second] = state.fighters;
        expect(distanceSquared(state)).toBeGreaterThanOrEqual(MIN_DISTANCE ** 2);
        for (const fighter of state.fighters) {
          expect(fighter.x).toBeGreaterThanOrEqual(FIGHTER_HALF_WIDTH);
          expect(fighter.x).toBeLessThanOrEqual(ARENA_WIDTH - FIGHTER_HALF_WIDTH);
          expect(fighter.z).toBeGreaterThanOrEqual(FIGHTER_HALF_WIDTH);
          expect(fighter.z).toBeLessThanOrEqual(ARENA_DEPTH - FIGHTER_HALF_WIDTH);
        }
        if (tick === settledFrom)
          positions = JSON.stringify([first.x, first.z, second.x, second.z]);
        if (tick > settledFrom) {
          expect(JSON.stringify([first.x, first.z, second.x, second.z])).toBe(positions);
        }
      }
    },
  );

  it('never overlaps or leaves the arena under random walking', () => {
    const inputs: InputFrame[] = [
      NO_INPUT,
      UP,
      DOWN,
      LEFT,
      RIGHT,
      DOWN_RIGHT,
      UP_LEFT,
      { ...NO_INPUT, up: true, right: true },
      { ...NO_INPUT, down: true, left: true },
    ];
    let state = fightAt([60, 60], [120, 90]);
    let rng = SEED;
    for (let block = 0; block < 300; block++) {
      const first = randomInt(rng, inputs.length);
      const second = randomInt(first.state, inputs.length);
      rng = second.state;
      for (let tick = 0; tick < 12; tick++) {
        state = stepMatch(state, [
          inputs[first.value] ?? NO_INPUT,
          inputs[second.value] ?? NO_INPUT,
        ]);
        expect(distanceSquared(state)).toBeGreaterThanOrEqual(MIN_DISTANCE ** 2);
      }
    }
  });
});

describe('AI on the floor', () => {
  it('uses depth during a whole match and stays inside the arena', () => {
    const params = DIFFICULTIES.cm;
    let state = createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED });
    let first = createAiMemory(SEED);
    let second = createAiMemory(SEED + 100);
    const depths = new Set<number>();
    while (state.phase !== 'matchEnd') {
      const a = decideAi(state, 0, params, first);
      const b = decideAi(state, 1, params, second);
      first = a.memory;
      second = b.memory;
      state = stepMatch(state, [a.input, b.input]);
      for (const fighter of state.fighters) {
        depths.add(fighter.z);
        expect(fighter.z).toBeGreaterThanOrEqual(FIGHTER_HALF_WIDTH);
        expect(fighter.z).toBeLessThanOrEqual(ARENA_DEPTH - FIGHTER_HALF_WIDTH);
      }
    }
    expect(depths.size).toBeGreaterThan(1);
  });
});
