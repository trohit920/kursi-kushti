import { describe, expect, it } from 'vitest';
import { ARENA_WIDTH, FIGHTER_HALF_WIDTH, START_X, WALK_SPEED } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const WALK_STEPS = 10;
const MAX_JUMP_STEPS = 41;
const LONG_WALK_STEPS = 300;
const RIGHT: InputFrame = { ...NO_INPUT, right: true };
const LEFT: InputFrame = { ...NO_INPUT, left: true };
const BOTH: InputFrame = { ...NO_INPUT, left: true, right: true };
const JUMP: InputFrame = { ...NO_INPUT, jump: true };
const fresh = () => skipIntro(createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: SEED }));

describe('movement', () => {
  it('walks right at WALK_SPEED per tick', () => {
    const state = run(fresh(), [RIGHT, NO_INPUT], WALK_STEPS);
    expect(state.fighters[0].x).toBe(START_X[0] + WALK_STEPS * WALK_SPEED);
    expect(state.fighters[0].action).toBe('walk');
  });

  it('does not move when left and right are both held', () => {
    const state = run(fresh(), [BOTH, NO_INPUT], WALK_STEPS);
    expect(state.fighters[0].x).toBe(START_X[0]);
  });

  it('jumps and lands within 41 steps', () => {
    const first = stepMatch(fresh(), [JUMP, NO_INPUT]);
    expect(first.fighters[0].y).toBeGreaterThan(0);
    expect(first.fighters[0].grounded).toBe(false);
    const landed = run(fresh(), [JUMP, NO_INPUT], MAX_JUMP_STEPS);
    expect(landed.fighters[0].y).toBe(0);
    expect(landed.fighters[0].grounded).toBe(true);
  });

  it('does not re-jump while jump stays held, and re-jumps after release', () => {
    const landed = run(fresh(), [JUMP, NO_INPUT], MAX_JUMP_STEPS);
    expect(stepMatch(landed, [JUMP, NO_INPUT]).fighters[0].grounded).toBe(true);
    const released = stepMatch(landed, [NO_INPUT, NO_INPUT]);
    expect(stepMatch(released, [JUMP, NO_INPUT]).fighters[0].grounded).toBe(false);
  });

  it('has no double jump', () => {
    let state = run(fresh(), [JUMP, NO_INPUT], 2);
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    const before = state.fighters[0].velocityY;
    state = stepMatch(state, [JUMP, NO_INPUT]);
    expect(state.fighters[0].velocityY).toBeLessThan(before);
  });

  it('keeps fighters inside the arena', () => {
    const left = run(fresh(), [LEFT, RIGHT], LONG_WALK_STEPS);
    for (const fighter of left.fighters) {
      expect(fighter.x).toBeGreaterThanOrEqual(FIGHTER_HALF_WIDTH);
      expect(fighter.x).toBeLessThanOrEqual(ARENA_WIDTH - FIGHTER_HALF_WIDTH);
    }
  });
});

describe('facing', () => {
  it('faces fighters toward each other at start', () => {
    const state = fresh();
    expect([state.fighters[0].facing, state.fighters[1].facing]).toEqual([1, -1]);
  });

  it('swaps facing after crossing via jump', () => {
    let state = run(fresh(), [RIGHT, LEFT], LONG_WALK_STEPS);
    const jumpRight: InputFrame = { ...JUMP, right: true };
    state = run(state, [jumpRight, NO_INPUT], 1);
    state = run(state, [RIGHT, NO_INPUT], MAX_JUMP_STEPS - 1);
    expect(state.fighters[0].x).toBeGreaterThan(state.fighters[1].x);
    expect(state.fighters[0].facing).toBe(-1);
    expect(state.fighters[1].facing).toBe(1);
  });
});

describe('collision', () => {
  it('keeps grounded fighters apart when walking into each other', () => {
    const state = run(fresh(), [RIGHT, LEFT], LONG_WALK_STEPS);
    expect(Math.abs(state.fighters[0].x - state.fighters[1].x)).toBeGreaterThanOrEqual(
      2 * FIGHTER_HALF_WIDTH,
    );
  });

  it('pushes the other fighter when one is pinned to a wall', () => {
    const pinned = run(fresh(), [LEFT, NO_INPUT], LONG_WALK_STEPS);
    expect(pinned.fighters[0].x).toBe(FIGHTER_HALF_WIDTH);
    const pushed = run(pinned, [LEFT, LEFT], LONG_WALK_STEPS);
    expect(pushed.fighters[0].x).toBe(FIGHTER_HALF_WIDTH);
    expect(pushed.fighters[1].x).toBe(3 * FIGHTER_HALF_WIDTH);
  });
});

describe('purity', () => {
  it('steps a deep-frozen state and equals its JSON round-trip', () => {
    const frozen = deepFreeze(createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: SEED }));
    const next = stepMatch(frozen, [RIGHT, LEFT]);
    expect(next).toEqual(JSON.parse(JSON.stringify(next)));
    expect(frozen.tick).toBe(0);
  });
});
