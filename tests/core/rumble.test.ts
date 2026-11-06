import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES } from '../../src/core/ai/difficulty';
import { INTRO_TICKS, ROUND_END_TICKS, ROUND_TICKS, SUPER_MAX } from '../../src/core/constants';
import { FIGHTERS } from '../../src/core/data/fighters';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  createRumble,
  RUMBLE_HEAL_PCT,
  RUMBLE_OPPONENTS,
  type RumbleConfig,
  RumbleRosterError,
  recordRumbleFight,
  rumbleOpponent,
} from '../../src/core/rumble';
import { type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run } from './helpers';

const ROSTER = Object.keys(FIGHTERS);
const CONFIG: RumbleConfig = { seed: 42, playerId: 'mody', roster: ROSTER, difficulty: 'mla' };
const FAIRNESS_SEEDS = 1400;
const ONE_FIGHT_BUDGET = INTRO_TICKS + ROUND_TICKS + ROUND_END_TICKS + 1;

/** A finished one-round match in which the player ends on the given health and meters. */
function ended(
  winner: 0 | 1 | null,
  health: number,
  extra: { special?: number; super?: number; used?: boolean } = {},
): Pick<MatchState, 'winner' | 'fighters'> {
  const match = createMatch({ fighterIds: ['mody', 'cyber'], seed: 1, maxRounds: 1 });
  const player = match.fighters[0];
  player.health = health;
  player.special = extra.special ?? 0;
  player.super = extra.super ?? 0;
  player.passive.usedFamilySeat = extra.used ?? false;
  return { winner, fighters: match.fighters };
}

/** Plays out the fight phase with one side driven by the PM AI and the other standing idle. */
function fightWithAi(start: MatchState, aiSide: 0 | 1, seed: number): MatchState {
  let state = start;
  let memory = createAiMemory(seed);
  for (let i = 0; i < ONE_FIGHT_BUDGET && state.phase === 'fight'; i++) {
    const ai = decideAi(state, aiSide, DIFFICULTIES.pm, memory);
    memory = ai.memory;
    state = stepMatch(state, aiSide === 0 ? [ai.input, NO_INPUT] : [NO_INPUT, ai.input]);
  }
  return state;
}

describe('createRumble', () => {
  it('samples five distinct opponents, never the player, the same for the same seed', () => {
    const rumble = createRumble(CONFIG);
    expect(rumble.opponents).toHaveLength(RUMBLE_OPPONENTS);
    expect(new Set(rumble.opponents).size).toBe(RUMBLE_OPPONENTS);
    expect(rumble.opponents).not.toContain('mody');
    expect(createRumble(CONFIG)).toEqual(rumble);
    expect(createRumble({ ...CONFIG, seed: 43 }).opponents).not.toEqual(rumble.opponents);
    expect(rumble.status).toBe('fighting');
    expect(rumble.carried).toBeNull();
  });

  it('accepts a custom fighter as the player and only draws the roster', () => {
    const rumble = createRumble({ ...CONFIG, playerId: 'custom-abc' });
    for (const id of rumble.opponents) expect(ROSTER).toContain(id);
  });

  it('refuses a roster too small to fill the card', () => {
    expect(() => createRumble({ ...CONFIG, roster: ['mody', 'cyber'] })).toThrow(RumbleRosterError);
  });

  it('draws every fighter about equally often across seeds, so no party is favoured', () => {
    const counts = new Map<string, number>();
    for (let seed = 0; seed < FAIRNESS_SEEDS; seed++) {
      const { opponents } = createRumble({ ...CONFIG, seed, playerId: 'custom-abc' });
      for (const id of opponents) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const expected = (FAIRNESS_SEEDS * RUMBLE_OPPONENTS) / ROSTER.length;
    for (const id of ROSTER) {
      const count = counts.get(id) ?? 0;
      expect(count).toBeGreaterThan(expected * 0.85);
      expect(count).toBeLessThan(expected * 1.15);
    }
  });
});

describe('recordRumbleFight', () => {
  it('moves on after a win with health carried, a 15 percent heal and the meters kept', () => {
    const rumble = deepFreeze(createRumble(CONFIG));
    const next = recordRumbleFight(
      rumble,
      ended(0, 1000, { special: 300, super: 700, used: true }),
    );
    const maxHealth = ended(0, 1).fighters[0].maxHealth;
    expect(next.fightIndex).toBe(1);
    expect(next.status).toBe('fighting');
    expect(next.beaten).toEqual([rumble.opponents[0]]);
    expect(next.carried).toEqual({
      health: 1000 + Math.trunc((maxHealth * RUMBLE_HEAL_PCT) / 100),
      special: 300,
      super: 700,
      usedFamilySeat: true,
    });
    expect(rumbleOpponent(next)).toBe(rumble.opponents[1]);
  });

  it('never heals above the maximum', () => {
    const maxHealth = ended(0, 1).fighters[0].maxHealth;
    const next = recordRumbleFight(createRumble(CONFIG), ended(0, maxHealth - 1));
    expect(next.carried?.health).toBe(maxHealth);
  });

  it('ends the run on a KO or a time-out loss, with the fights won so far', () => {
    const first = recordRumbleFight(createRumble(CONFIG), ended(0, 500));
    const lost = recordRumbleFight(first, ended(1, 0));
    expect(lost.status).toBe('lost');
    expect(lost.beaten).toHaveLength(1);
    expect(rumbleOpponent(lost)).toBeNull();
    expect(recordRumbleFight(first, ended(1, 700)).status).toBe('lost');
  });

  it('treats a double KO as a loss and a level time-out as surviving', () => {
    const rumble = createRumble(CONFIG);
    expect(recordRumbleFight(rumble, ended(null, 0)).status).toBe('lost');
    const level = recordRumbleFight(rumble, ended(null, 900));
    expect(level.status).toBe('fighting');
    expect(level.fightIndex).toBe(1);
  });

  it('wins after the fifth opponent falls and ignores anything after the end', () => {
    let rumble = createRumble(CONFIG);
    for (let i = 0; i < RUMBLE_OPPONENTS; i++) rumble = recordRumbleFight(rumble, ended(0, 800));
    expect(rumble.status).toBe('won');
    expect(rumble.beaten).toEqual(rumble.opponents);
    expect(rumbleOpponent(rumble)).toBeNull();
    expect(recordRumbleFight(rumble, ended(1, 0))).toEqual(rumble);
  });
});

describe('a one-round fight in the core', () => {
  it('ends the match on the first fall when the AI side falls first', () => {
    let state = createMatch({ fighterIds: ['mody', 'cyber'], seed: 5, maxRounds: 1 });
    state = run(state, [NO_INPUT, NO_INPUT], INTRO_TICKS);
    state = { ...state, fighters: [state.fighters[0], { ...state.fighters[1], health: 1 }] };
    state = fightWithAi(state, 0, 50);
    expect(state.fighters[1].health).toBeLessThanOrEqual(0);
    state = run(state, [NO_INPUT, NO_INPUT], ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(0);
    expect(state.round).toBe(1);
    expect(state.roundWins).toEqual([1, 0]);
  });

  it('ends on the first fall when the player falls first', () => {
    let state = createMatch({ fighterIds: ['mody', 'cyber'], seed: 5, maxRounds: 1 });
    state = run(state, [NO_INPUT, NO_INPUT], INTRO_TICKS);
    state = { ...state, fighters: [{ ...state.fighters[0], health: 1 }, state.fighters[1]] };
    state = fightWithAi(state, 1, 51);
    state = run(state, [NO_INPUT, NO_INPUT], ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(1);
  });

  it('ends on a time-out with the healthier fighter the winner', () => {
    let state = createMatch({ fighterIds: ['mody', 'cyber'], seed: 5, maxRounds: 1 });
    state = { ...state, fighters: [{ ...state.fighters[0], health: 10 }, state.fighters[1]] };
    state = run(state, [NO_INPUT, NO_INPUT], ONE_FIGHT_BUDGET);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(1);
  });

  it('starts the player from what was carried, leaving the rival fresh', () => {
    const carried = { health: 1234, special: 55, super: SUPER_MAX, usedFamilySeat: true };
    const state = createMatch({
      fighterIds: ['mody', 'cyber'],
      seed: 5,
      maxRounds: 1,
      playerStart: carried,
    });
    const [player, rival] = state.fighters;
    expect(player.health).toBe(1234);
    expect(player.special).toBe(55);
    expect(player.super).toBe(SUPER_MAX);
    expect(player.passive.usedFamilySeat).toBe(true);
    expect(rival.health).toBe(rival.maxHealth);
    expect(rival.super).toBe(0);
  });

  it('leaves a match with no such options exactly as it was', () => {
    const state = createMatch({ fighterIds: ['mody', 'cyber'], seed: 5 });
    expect(Object.hasOwn(state, 'maxRounds')).toBe(false);
  });
});
