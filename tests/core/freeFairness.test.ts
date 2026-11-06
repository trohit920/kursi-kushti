/** Fairness of the floor: mirrored play mirrors exactly, state stays clean integers, replays repeat. */

import { describe, expect, it } from 'vitest';
import { ARENA_DEPTH, ARENA_WIDTH, SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { createMatch, stepMatch } from '../../src/core/match';
import { randomInt } from '../../src/core/rng';
import {
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const SPECIAL: InputFrame = { ...NO_INPUT, special: true };
const SUPER: InputFrame = { ...NO_INPUT, super: true };
const HEALTH = 3000;
const MIRROR_BLOCKS = 200;
const BLOCK_TICKS = 7;
const METER_REFILL_BLOCKS = 20;

/** Fight with full meters and no shield, the fighters at the given floor positions. */
function fightAt(
  [x0, z0]: [number, number],
  [x1, z1]: [number, number],
  ids: [string, string] = ['mody', 'cyber'],
): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ids, seed: SEED }));
  for (const fighter of state.fighters) {
    fighter.passive.shieldHp = 0;
    fighter.special = SPECIAL_MAX;
    fighter.super = SUPER_MAX;
  }
  state.fighters[0].x = x0;
  state.fighters[0].z = z0;
  state.fighters[1].x = x1;
  state.fighters[1].z = z1;
  return state;
}

describe('mirror fairness through the arena centre', () => {
  const INPUTS: InputFrame[] = [
    NO_INPUT,
    { ...NO_INPUT, right: true },
    { ...NO_INPUT, left: true },
    { ...NO_INPUT, up: true },
    { ...NO_INPUT, down: true },
    { ...NO_INPUT, up: true, right: true },
    { ...NO_INPUT, down: true, left: true },
    { ...NO_INPUT, jump: true },
    PUNCH,
    KICK,
    SPECIAL,
    SUPER,
    { ...NO_INPUT, parry: true },
  ];

  function mirroredInput(input: InputFrame): InputFrame {
    return { ...input, left: input.right, right: input.left, up: input.down, down: input.up };
  }

  function mirrorFighter(fighter: FighterState): FighterState {
    return {
      ...fighter,
      x: ARENA_WIDTH - fighter.x,
      z: ARENA_DEPTH - fighter.z,
      facing: fighter.facing === 1 ? -1 : 1,
      facingX: 0 - fighter.facingX,
      facingZ: 0 - fighter.facingZ,
      velocityX: 0 - fighter.velocityX,
      velocityZ: 0 - fighter.velocityZ,
      knockbackX: 0 - fighter.knockbackX,
      knockbackZ: 0 - fighter.knockbackZ,
      knockbackDirX: 0 - fighter.knockbackDirX,
      knockbackDirZ: 0 - fighter.knockbackDirZ,
      attack:
        fighter.attack === null
          ? null
          : { ...fighter.attack, dirX: 0 - fighter.attack.dirX, dirZ: 0 - fighter.attack.dirZ },
      previousInput: mirroredInput(fighter.previousInput),
    };
  }

  /** Mirrors a whole starting state; seats stay the same. */
  function mirrorState(state: MatchState): MatchState {
    return {
      ...state,
      fighters: [mirrorFighter(state.fighters[0]), mirrorFighter(state.fighters[1])],
    };
  }

  /**
   * Documented exceptions, left out rather than hoped away with lucky seeds:
   * 1. Home Turf is bound to the seat (its home half is the seat's starting half), so a mirrored
   *    match deliberately differs for fighters with that passive; they are not paired here.
   * 2. A finished round puts both seats back on their fixed starting sides, which is not a mirror
   *    of the earlier positions; each script stops comparing when the round leaves the fight phase.
   */
  const MIRRORED_PAIRS: Array<[string, string]> = [
    ['mody', 'cyber'],
    ['mody', 'mody'],
    ['rahool', 'gavel'],
    ['tez', 'palti'],
    ['ribbon', 'camera'],
    ['maya', 'cockroach'],
    ['kejri', 'rahool'],
  ];
  const MIRROR_SEEDS = [SEED, SEED + 1, SEED + 2, SEED + 3, SEED + 4, SEED + 5];

  it('leaves out every fighter whose passive is bound to its seat', () => {
    for (const pair of MIRRORED_PAIRS) {
      for (const id of pair) expect(getFighterDef(id).passive).not.toBe('homeTurf');
    }
  });

  it.each(MIRRORED_PAIRS)('keeps %s versus %s mirrored under mirrored scripts', (first, second) => {
    let hits = 0;
    for (const seed of MIRROR_SEEDS) {
      let state = fightAt([600, 300], [760, 410], [first, second]);
      let mirror = mirrorState(state);
      let rng = seed;
      for (let block = 0; block < MIRROR_BLOCKS && state.phase === 'fight'; block++) {
        const left = randomInt(rng, INPUTS.length);
        const right = randomInt(left.state, INPUTS.length);
        rng = right.state;
        if (block % METER_REFILL_BLOCKS === 0) {
          for (const match of [state, mirror]) {
            for (const fighter of match.fighters) {
              fighter.special = SPECIAL_MAX;
              fighter.super = SUPER_MAX;
            }
          }
        }
        const inputs: [InputFrame, InputFrame] = [
          INPUTS[left.value] ?? NO_INPUT,
          INPUTS[right.value] ?? NO_INPUT,
        ];
        for (let tick = 0; tick < BLOCK_TICKS && state.phase === 'fight'; tick++) {
          state = stepMatch(state, inputs);
          mirror = stepMatch(mirror, [mirroredInput(inputs[0]), mirroredInput(inputs[1])]);
          if (state.phase !== 'fight') break;
          hits += state.events.filter((event) => event.type === 'hit').length;
          expect(mirror.fighters[0]).toEqual(mirrorFighter(state.fighters[0]));
          expect(mirror.fighters[1]).toEqual(mirrorFighter(state.fighters[1]));
        }
      }
    }
    expect(hits).toBeGreaterThan(0);
  });
});

describe('state stays clean', () => {
  /** Lists the paths of any non-integer or negative-zero number inside a value. */
  function dirtyNumbers(value: unknown, path = 'state'): string[] {
    if (typeof value === 'number') {
      return Number.isInteger(value) && !Object.is(value, -0) ? [] : [`${path}=${value}`];
    }
    if (typeof value !== 'object' || value === null) return [];
    return Object.entries(value).flatMap(([key, child]) => dirtyNumbers(child, `${path}.${key}`));
  }

  it('never holds a negative zero or a float, whatever is pressed', () => {
    const INPUTS: InputFrame[] = [
      PUNCH,
      KICK,
      SPECIAL,
      SUPER,
      NO_INPUT,
      { ...NO_INPUT, left: true },
      { ...NO_INPUT, up: true, left: true },
      { ...NO_INPUT, down: true, left: true },
      { ...NO_INPUT, jump: true, up: true },
      { ...NO_INPUT, parry: true },
    ];
    let state = fightAt([900, 700], [760, 500]);
    let rng = SEED;
    for (let block = 0; block < 500; block++) {
      const first = randomInt(rng, INPUTS.length);
      const second = randomInt(first.state, INPUTS.length);
      rng = second.state;
      for (const fighter of state.fighters) {
        fighter.special = SPECIAL_MAX;
        fighter.super = SUPER_MAX;
        fighter.health = HEALTH;
      }
      for (let tick = 0; tick < 6; tick++) {
        state = stepMatch(state, [
          INPUTS[first.value] ?? NO_INPUT,
          INPUTS[second.value] ?? NO_INPUT,
        ]);
        const { defs: _defs, ...numbers } = state;
        expect(dirtyNumbers(numbers)).toEqual([]);
      }
    }
  });
});

describe('replay on the floor', () => {
  it('is identical run to run with depth in play', () => {
    const play = (): string[] => {
      let state = fightAt([600, 300], [760, 410]);
      let rng = SEED;
      const frames: string[] = [];
      for (let tick = 0; tick < 900; tick++) {
        const first = randomInt(rng, 8);
        const second = randomInt(first.state, 8);
        rng = second.state;
        const input = (value: number): InputFrame => ({
          ...NO_INPUT,
          up: value === 0,
          down: value === 1,
          left: value === 2,
          right: value === 3,
          punch: value === 4,
          kick: value === 5,
          jump: value === 6,
        });
        state = stepMatch(state, [input(first.value), input(second.value)]);
        frames.push(JSON.stringify(state));
      }
      return frames;
    };
    expect(play()).toEqual(play());
  });
});
