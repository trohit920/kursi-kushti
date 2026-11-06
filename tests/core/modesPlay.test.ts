/** Every mode, played whole: determinism, mirror fairness, a bounded end for AI against AI, and scripted wins and losses. */

import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, DIFFICULTY_LADDER, type DifficultyId } from '../../src/core/ai/difficulty';
import {
  ARENA_DEPTH,
  ARENA_WIDTH,
  INTRO_TICKS,
  MODE_TICK_LIMIT,
  ROUND_END_TICKS,
  SPECIAL_MAX,
  SUPER_MAX,
} from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import type { RulesKind } from '../../src/core/modes/modeTypes';
import { randomInt } from '../../src/core/rng';
import {
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { skipIntro } from './helpers';
import { human } from './scriptedHuman';

const MODES: readonly RulesKind[] = ['lastman', 'nomans', 'tlc'];
const SEEDS = [1, 2, 3, 4, 5];
const AI_OFFSET = 100;
const MATCH_BUDGET = INTRO_TICKS + MODE_TICK_LIMIT + ROUND_END_TICKS + 1;
const MASH_EVERY = 4;
const TICKS_PER_MINUTE = 3600;
const MINUTES_LIMIT = 5;

/** Plays the AI on both sides until the match ends or the budget is spent. */
function aiVersusAi(rules: RulesKind, tier: DifficultyId, seed: number): MatchState {
  let state = createMatch({ fighterIds: ['mody', 'kejri'], seed, rules });
  let first = createAiMemory(seed);
  let second = createAiMemory(seed + AI_OFFSET);
  for (let tick = 0; tick < MATCH_BUDGET && state.phase !== 'matchEnd'; tick++) {
    const a = decideAi(state, 0, DIFFICULTIES[tier], first);
    const b = decideAi(state, 1, DIFFICULTIES[tier], second);
    first = a.memory;
    second = b.memory;
    state = stepMatch(state, [a.input, b.input]);
  }
  return state;
}

/** A player who fights with the scripted human and mashes when down. */
function fighter(state: MatchState): InputFrame {
  if (state.fighters[0].action !== 'ko') return human(state);
  return { ...NO_INPUT, punch: state.tick % MASH_EVERY === 0 };
}

/** Plays a scripted player as side 0 against the AI on a tier. */
function versusAi(
  rules: RulesKind,
  tier: DifficultyId,
  seed: number,
  player: (state: MatchState) => InputFrame,
): MatchState {
  let state = createMatch({ fighterIds: ['mody', 'kejri'], seed, rules });
  let memory = createAiMemory(seed + AI_OFFSET);
  for (let tick = 0; tick < MATCH_BUDGET && state.phase !== 'matchEnd'; tick++) {
    const ai = decideAi(state, 1, DIFFICULTIES[tier], memory);
    memory = ai.memory;
    state = stepMatch(state, [player(state), ai.input]);
  }
  return state;
}

describe('the budget', () => {
  it('is five minutes of real time at most', () => {
    expect(MODE_TICK_LIMIT).toBe(MINUTES_LIMIT * TICKS_PER_MINUTE);
  });
});

describe.each(MODES)('%s, whole matches', (rules) => {
  it.each(DIFFICULTY_LADDER)('AI against AI always finishes at %s', (tier) => {
    for (const seed of SEEDS) {
      const state = aiVersusAi(rules, tier, seed);
      expect(state.phase).toBe('matchEnd');
      expect(state.tick).toBeLessThanOrEqual(MATCH_BUDGET);
    }
  });

  it('never hangs when nobody touches a key', () => {
    let state = createMatch({ fighterIds: ['mody', 'kejri'], seed: 3, rules });
    let ticks = 0;
    while (state.phase !== 'matchEnd' && ticks <= MATCH_BUDGET) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      ticks += 1;
    }
    expect(state.phase).toBe('matchEnd');
  });

  it('replays identically for a seed', () => {
    const trace = (): string[] => {
      let state = createMatch({ fighterIds: ['mody', 'kejri'], seed: 9, rules });
      let memory = createAiMemory(9);
      const out: string[] = [];
      for (let tick = 0; tick < 3000; tick++) {
        const ai = decideAi(state, 1, DIFFICULTIES.cm, memory);
        memory = ai.memory;
        state = stepMatch(state, [fighter(state), ai.input]);
        out.push(JSON.stringify(state));
      }
      return out;
    };
    expect(trace()).toEqual(trace());
  });

  it('keeps every number in the state a clean integer', () => {
    const dirty = (value: unknown, path = 'state'): string[] => {
      if (typeof value === 'number') {
        return Number.isInteger(value) && !Object.is(value, -0) ? [] : [`${path}=${value}`];
      }
      if (typeof value !== 'object' || value === null) return [];
      return Object.entries(value).flatMap(([key, child]) => dirty(child, `${path}.${key}`));
    };
    let state = createMatch({ fighterIds: ['mody', 'kejri'], seed: 4, rules });
    let memory = createAiMemory(4);
    for (let tick = 0; tick < 2400; tick++) {
      const ai = decideAi(state, 1, DIFFICULTIES.pm, memory);
      memory = ai.memory;
      state = stepMatch(state, [fighter(state), ai.input]);
      expect(dirty({ rules: state.rules, fighters: state.fighters })).toEqual([]);
    }
  });

  it('can be won against Panchayat by a scripted player', () => {
    const wins = SEEDS.filter((seed) => versusAi(rules, 'panchayat', seed, fighter).winner === 0);
    expect(wins.length).toBeGreaterThanOrEqual(4);
  });

  it('can be lost by a player who does nothing', () => {
    const losses = SEEDS.filter((seed) => versusAi(rules, 'pm', seed, () => NO_INPUT).winner === 1);
    expect(losses).toEqual(SEEDS);
  });
});

describe('mirror fairness in every mode', () => {
  const INPUTS: InputFrame[] = [
    NO_INPUT,
    { ...NO_INPUT, right: true },
    { ...NO_INPUT, left: true },
    { ...NO_INPUT, up: true },
    { ...NO_INPUT, down: true },
    { ...NO_INPUT, up: true, right: true },
    { ...NO_INPUT, down: true, left: true },
    { ...NO_INPUT, jump: true },
    { ...NO_INPUT, punch: true },
    { ...NO_INPUT, kick: true },
    { ...NO_INPUT, special: true },
    { ...NO_INPUT, super: true },
    { ...NO_INPUT, parry: true },
  ];
  const BLOCKS = 240;
  const BLOCK_TICKS = 7;
  const REFILL_BLOCKS = 20;
  const LOW_HEALTH = 260;
  const NO_SPAWN = 1_000_000;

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

  function mirrorRules(rules: MatchState['rules']): MatchState['rules'] {
    if (rules.kind !== 'tlc') return rules;
    return {
      ...rules,
      items: rules.items.map((item) => ({
        ...item,
        x: ARENA_WIDTH - item.x,
        z: ARENA_DEPTH - item.z,
      })),
    };
  }

  function mirrorState(state: MatchState): MatchState {
    return {
      ...state,
      rules: mirrorRules(state.rules),
      fighters: [mirrorFighter(state.fighters[0]), mirrorFighter(state.fighters[1])],
    };
  }

  /**
   * A fight close to its first falls. Documented exceptions, left out rather than hoped away:
   * 1. Home Turf is bound to the seat, so no fighter with it is paired here (as in freeFairness).
   * 2. TLC draws one spawn spot from one generator, which cannot mirror itself. Spawning is pushed off
   *    and mirrored items are laid by hand, so pickups, chairs, ladders and tables are all compared.
   */
  function start(rules: RulesKind, ids: [string, string]): MatchState {
    const state = skipIntro(createMatch({ fighterIds: ids, seed: 42, rules }));
    state.fighters[0].x = 650;
    state.fighters[0].z = 300;
    state.fighters[1].x = 790;
    state.fighters[1].z = 410;
    for (const fighter of state.fighters) {
      fighter.health = LOW_HEALTH;
      fighter.passive.shieldHp = 0;
      fighter.special = SPECIAL_MAX;
      fighter.super = SUPER_MAX;
    }
    if (state.rules.kind === 'tlc') {
      state.rules = {
        ...state.rules,
        ticksToSpawn: NO_SPAWN,
        items: [
          { id: 1, kind: 'chair', x: 700, z: 330 },
          { id: 2, kind: 'ladder', x: 760, z: 390 },
          { id: 3, kind: 'table', x: 880, z: 460 },
          { id: 4, kind: 'table', x: 600, z: 250 },
        ],
      };
    }
    return state;
  }

  const PAIRS: Array<[string, string]> = [
    ['mody', 'cyber'],
    ['mody', 'mody'],
    ['kejri', 'rahool'],
    ['tez', 'palti'],
  ];

  it.each(MODES)('%s stays mirrored under mirrored scripts', (rules) => {
    let hits = 0;
    let downs = 0;
    for (const pair of PAIRS) {
      for (const seed of [42, 43, 44, 45]) {
        let state = start(rules, pair);
        let mirror = mirrorState(state);
        let rng = seed;
        for (let block = 0; block < BLOCKS && state.phase === 'fight'; block++) {
          const left = randomInt(rng, INPUTS.length);
          const right = randomInt(left.state, INPUTS.length);
          rng = right.state;
          if (block % REFILL_BLOCKS === 0) {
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
            downs += state.events.filter((event) => event.type === 'ko').length;
            if (state.phase !== 'fight') {
              expect(mirror.phase).toBe(state.phase);
              expect(mirror.roundWins).toEqual(state.roundWins);
              break;
            }
            hits += state.events.filter((event) => event.type === 'hit').length;
            expect(mirror.fighters[0]).toEqual(mirrorFighter(state.fighters[0]));
            expect(mirror.fighters[1]).toEqual(mirrorFighter(state.fighters[1]));
            expect(mirror.rules).toEqual(mirrorRules(state.rules));
          }
        }
      }
    }
    expect(hits).toBeGreaterThan(0);
    expect(downs).toBeGreaterThan(0);
  });

  it.each(MODES)('%s treats two identical fighters alike when nothing is pressed', (rules) => {
    let state = createMatch({ fighterIds: ['mody', 'mody'], seed: 2, rules });
    if (state.rules.kind === 'tlc')
      state = { ...state, rules: { ...state.rules, ticksToSpawn: NO_SPAWN } };
    for (let tick = 0; tick < MATCH_BUDGET && state.phase !== 'matchEnd'; tick++) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    }
    expect(state.fighters[0].health).toBe(state.fighters[1].health);
    expect(state.isDraw).toBe(true);
  });
});
