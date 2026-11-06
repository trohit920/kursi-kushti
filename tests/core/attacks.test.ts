import { describe, expect, it } from 'vitest';
import {
  ARENA_WIDTH,
  ATTACK_INPUT_BUFFER_TICKS,
  FIGHTER_HALF_WIDTH,
  MAX_HEALTH,
} from '../../src/core/constants';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const PUNCH_DAMAGE = 40;
const HIT_STEP = 6;
const STARTUP_STEPS = 5;
const SETTLE_STEPS = 40;
const ABOVE_HITBOX_Y = 200;
const AIR_ATTACKER_Y = 50;

/** Builds a match with the two fighters placed at the given x positions. */
function placed(x0: number, x1: number): MatchState {
  const base = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
  // Mechanics under test predate Firewall Patch; start with the shield spent so damage is unabsorbed.
  base.fighters[1].passive.shieldHp = 0;
  base.fighters[0].x = x0;
  base.fighters[1].x = x1;
  return base;
}

/** Counts hit events in a state. */
function hitEvents(state: MatchState): number {
  return state.events.filter((event) => event.type === 'hit').length;
}

describe('moves', () => {
  it('defines punch and kick with the specified values and no zone', () => {
    expect(getMove('punch')).toMatchObject({
      startup: 5,
      active: 3,
      recovery: 8,
      damage: 40,
      hitstun: 14,
      blockstun: 8,
      reach: 110,
      knockback: 6,
      zone: null,
    });
    expect(getMove('kick')).toMatchObject({
      startup: 8,
      active: 4,
      recovery: 12,
      damage: 60,
      hitstun: 18,
      blockstun: 10,
      reach: 130,
      knockback: 10,
      zone: null,
    });
  });
});

describe('hit detection', () => {
  it('hits exactly once, on the first active tick', () => {
    const start = deepFreeze(placed(500, 600));
    expect(run(start, [PUNCH, NO_INPUT], STARTUP_STEPS).fighters[1].health).toBe(MAX_HEALTH);
    expect(run(start, [PUNCH, NO_INPUT], HIT_STEP).fighters[1].health).toBe(
      MAX_HEALTH - PUNCH_DAMAGE,
    );
    expect(run(start, [PUNCH, NO_INPUT], SETTLE_STEPS).fighters[1].health).toBe(
      MAX_HEALTH - PUNCH_DAMAGE,
    );
  });

  it('misses when out of reach', () => {
    const end = run(placed(500, 700), [PUNCH, NO_INPUT], SETTLE_STEPS);
    expect(end.fighters[1].health).toBe(MAX_HEALTH);
  });

  it('misses a defender above the hitbox', () => {
    const state = placed(500, 600);
    state.fighters[1].y = ABOVE_HITBOX_Y;
    state.fighters[1].grounded = false;
    const end = run(state, [PUNCH, NO_INPUT], HIT_STEP);
    expect(end.fighters[1].health).toBe(MAX_HEALTH);
  });

  it('allows air attacks that connect', () => {
    const state = placed(500, 600);
    state.fighters[0].y = AIR_ATTACKER_Y;
    state.fighters[0].grounded = false;
    const end = run(state, [PUNCH, NO_INPUT], HIT_STEP);
    expect(end.fighters[1].health).toBe(MAX_HEALTH - PUNCH_DAMAGE);
  });

  it('requires a fresh press to start an attack', () => {
    const state = placed(500, 600);
    state.fighters[0].previousInput = { ...PUNCH };
    const end = run(state, [PUNCH, NO_INPUT], SETTLE_STEPS);
    expect(end.fighters[0].attack).toBeNull();
    expect(end.fighters[1].health).toBe(MAX_HEALTH);
  });

  it('emits a hit event on the landing tick only', () => {
    const landed = run(placed(500, 600), [PUNCH, NO_INPUT], HIT_STEP);
    expect(hitEvents(landed)).toBe(1);
    expect(landed.events[0]).toMatchObject({
      type: 'hit',
      attacker: 0,
      defender: 1,
      moveId: 'punch',
      damage: PUNCH_DAMAGE,
      blocked: false,
    });
    expect(hitEvents(stepMatch(landed, [NO_INPUT, NO_INPUT]))).toBe(0);
  });
});

describe('hitstun and recovery', () => {
  it('stops the defender attacking until hitstun ends', () => {
    const hitstun = getMove('punch').hitstun;
    let state = run(placed(500, 600), [PUNCH, NO_INPUT], HIT_STEP);
    expect(state.fighters[1].action).toBe('hitstun');
    let firstAttackStep = 0;
    for (let i = 1; i <= hitstun + 2 && firstAttackStep === 0; i++) {
      state = stepMatch(state, [NO_INPUT, i % 2 === 1 ? PUNCH : NO_INPUT]);
      if (state.fighters[1].attack !== null) firstAttackStep = i;
    }
    expect(firstAttackStep).toBeGreaterThanOrEqual(hitstun);
  });

  it('keeps the attacker locked until recovery ends', () => {
    const move = getMove('punch');
    const total = move.startup + move.active + move.recovery;
    let state = stepMatch(placed(500, 900), [PUNCH, NO_INPUT]);
    expect(state.fighters[0].action).toBe('attack');
    for (let i = 1; i < total; i++) {
      const mashes = i % 2 === 0 && i < total - ATTACK_INPUT_BUFFER_TICKS;
      state = stepMatch(state, [mashes ? PUNCH : NO_INPUT, NO_INPUT]);
      expect(state.fighters[0].attack?.frame).toBe(i);
      expect(state.fighters[0].action).toBe('attack');
    }
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(state.fighters[0].attack).toBeNull();
    expect(state.fighters[0].action).toBe('idle');
  });
});

describe('knockback', () => {
  it('pushes the defender away and decays to zero', () => {
    const hit = run(placed(500, 600), [PUNCH, NO_INPUT], HIT_STEP);
    const hitX = hit.fighters[1].x;
    expect(stepMatch(hit, [NO_INPUT, NO_INPUT]).fighters[1].x).toBeGreaterThan(hitX);
    const settled = run(hit, [NO_INPUT, NO_INPUT], SETTLE_STEPS);
    expect(settled.fighters[1].x).toBeGreaterThan(hitX);
    expect(settled.fighters[1].knockbackX).toBe(0);
  });

  it('stops at the arena wall', () => {
    const wall = ARENA_WIDTH - FIGHTER_HALF_WIDTH;
    const end = run(placed(wall - 90, wall - 10), [PUNCH, NO_INPUT], SETTLE_STEPS);
    expect(end.fighters[1].x).toBe(wall);
    expect(end.fighters[1].health).toBe(MAX_HEALTH - PUNCH_DAMAGE);
  });
});

describe('simultaneous hits', () => {
  it('trades equally on the same tick', () => {
    const end = run(placed(750, 850), [PUNCH, PUNCH], HIT_STEP);
    expect(end.fighters[0].health).toBe(MAX_HEALTH - PUNCH_DAMAGE);
    expect(end.fighters[1].health).toBe(MAX_HEALTH - PUNCH_DAMAGE);
    expect(end.fighters[0].attack).toBeNull();
    expect(end.fighters[1].attack).toBeNull();
    expect(hitEvents(end)).toBe(2);
  });

  it('mirrors the outcome when fighters swap sides', () => {
    const left = run(placed(700, 800), [PUNCH, NO_INPUT], HIT_STEP);
    const right = run(placed(800, 700), [NO_INPUT, PUNCH], HIT_STEP);
    expect(right.fighters[0].health).toBe(left.fighters[1].health);
    expect(right.fighters[1].health).toBe(left.fighters[0].health);
    expect(right.fighters[0].x).toBe(left.fighters[1].x);
    expect(right.fighters[1].x).toBe(left.fighters[0].x);
  });

  it('cancels an attack hit during its startup, independent of player index', () => {
    const forward = run(placed(700, 800), [PUNCH, KICK], HIT_STEP);
    const swapped = run(placed(700, 800), [KICK, PUNCH], HIT_STEP);
    expect(forward.fighters[1].attack).toBeNull();
    expect(forward.fighters[1].health).toBe(MAX_HEALTH - PUNCH_DAMAGE);
    expect(swapped.fighters[0].attack).toBeNull();
    expect(swapped.fighters[0].health).toBe(MAX_HEALTH - PUNCH_DAMAGE);
    const later = run(forward, [NO_INPUT, NO_INPUT], SETTLE_STEPS);
    expect(later.fighters[0].health).toBe(MAX_HEALTH);
  });
});

describe('health', () => {
  it('never drops below zero', () => {
    const state = placed(500, 600);
    state.fighters[1].health = 10;
    const end = run(state, [PUNCH, NO_INPUT], HIT_STEP);
    expect(end.fighters[1].health).toBe(0);
  });
});
