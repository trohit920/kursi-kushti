import { describe, expect, it } from 'vitest';
import { SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { FIGHTERS, getFighterDef, UnknownFighterError } from '../../src/core/data/fighters';
import { createMatch, stepMatch } from '../../src/core/match';
import { gainSuper } from '../../src/core/meters';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { run, skipIntro } from './helpers';

const SEED = 42;
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const TICKS_TO_FULL = 600;
const EXTRA_TICKS = 5;
const RECHARGE_PER_TICK = 2;
const PUNCH_DAMAGE = 40;
const HIT_STEP = 6;
const ATTACKER_X = 500;
const DEFENDER_X = 560;
const CARRIED_SUPER = 500;
const PARTIAL_SPECIAL = 800;
const ROUND_END_WAIT = 150;
const INTRO_SAMPLE_TICKS = 10;

const newMatch = () => createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: SEED });
const fighting = () => skipIntro(newMatch());

/** Lands one punch from fighter 0 on fighter 1. */
function afterPunchHit(): MatchState {
  const start = fighting();
  // Mechanics under test predate Firewall Patch; start with the shield spent so damage is unabsorbed.
  start.fighters[1].passive.shieldHp = 0;
  start.fighters[0].x = ATTACKER_X;
  start.fighters[1].x = DEFENDER_X;
  return run(stepMatch(start, [PUNCH, NO_INPUT]), IDLE, HIT_STEP - 1);
}

describe('fighter data', () => {
  it('knows both first fighters and rejects unknown ids', () => {
    expect(Object.keys(FIGHTERS).sort()).toEqual(['bhashan', 'dashboard']);
    expect(getFighterDef('bhashan').id).toBe('bhashan');
    expect(() => getFighterDef('nobody')).toThrow(UnknownFighterError);
  });

  it('makes createMatch throw for an unknown fighter id', () => {
    expect(() => createMatch({ fighterIds: ['bhashan', 'nobody'], seed: SEED })).toThrow(
      UnknownFighterError,
    );
  });
});

describe('special meter', () => {
  it('starts empty and fills from 0 to full in 600 fight ticks', () => {
    const start = fighting();
    expect(start.fighters[0].special).toBe(0);
    const almost = run(start, IDLE, TICKS_TO_FULL - 1);
    expect(almost.fighters[0].special).toBe(SPECIAL_MAX - RECHARGE_PER_TICK);
    expect(run(start, IDLE, TICKS_TO_FULL).fighters[0].special).toBe(SPECIAL_MAX);
  });

  it('clamps at the maximum', () => {
    const state = run(fighting(), IDLE, TICKS_TO_FULL + EXTRA_TICKS);
    expect(state.fighters[1].special).toBe(SPECIAL_MAX);
  });

  it('does not recharge during the intro', () => {
    const intro = run(newMatch(), IDLE, INTRO_SAMPLE_TICKS);
    expect(intro.fighters[0].special).toBe(0);
  });

  it('resets special to 0 and carries super over into a new round', () => {
    const start = fighting();
    start.fighters[0].special = PARTIAL_SPECIAL;
    start.fighters[0].super = CARRIED_SUPER;
    start.fighters[1].health = 0;
    const ended = stepMatch(start, IDLE);
    expect(ended.phase).toBe('roundEnd');
    const next = run(ended, IDLE, ROUND_END_WAIT);
    expect(next.phase).toBe('intro');
    expect(next.fighters[0].special).toBe(0);
    expect(next.fighters[0].super).toBe(CARRIED_SUPER);
  });
});

describe('super meter', () => {
  it.each([
    [0, 40, 0, 40],
    [0, 0, 40, 20],
    [100, 40, 40, 160],
    [SUPER_MAX - 10, 40, 0, SUPER_MAX],
    [SUPER_MAX, 0, 40, SUPER_MAX],
  ])('gainSuper from %i dealing %i taking %i gives %i', (current, dealt, taken, expected) => {
    const fighter = { ...fighting().fighters[0], super: current };
    expect(gainSuper(fighter, dealt, taken)).toBe(expected);
  });

  it('fills the attacker by damage dealt and the defender by half the damage taken', () => {
    const state = afterPunchHit();
    expect(state.fighters[0].super).toBe(PUNCH_DAMAGE);
    expect(state.fighters[1].super).toBe(PUNCH_DAMAGE / 2);
  });
});
