import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, type DifficultyParams } from '../../src/core/ai/difficulty';
import { INTRO_TICKS, MAX_ROUNDS, ROUND_END_TICKS, ROUND_TICKS } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import type { GameEvent, InputFrame, MatchState } from '../../src/core/types';
import { deepFreeze, skipIntro } from './helpers';

const IDS: [string, string] = ['bhashan', 'dashboard'];
const ALWAYS_ATTACK: DifficultyParams = { ...DIFFICULTIES.cm, attackPct: 100 };
const TICK_BUDGET = MAX_ROUNDS * (INTRO_TICKS + ROUND_TICKS + ROUND_END_TICKS);

function fightWithGap(gap: number): MatchState {
  const state = skipIntro(createMatch({ fighterIds: IDS, seed: 1 }));
  const first = { ...state.fighters[0], x: 800 - gap / 2 };
  const second = { ...state.fighters[1], x: 800 + gap / 2 };
  return { ...state, fighters: [first, second] };
}

describe('difficulty table', () => {
  it('holds the specified values in field order', () => {
    expect(DIFFICULTIES.panchayat).toEqual({
      decisionIntervalTicks: 30,
      attackPct: 35,
      blockPct: 10,
      dodgePct: 5,
      comboPct: 0,
      meterPct: 20,
    });
    expect(DIFFICULTIES.mla).toEqual({
      decisionIntervalTicks: 18,
      attackPct: 55,
      blockPct: 30,
      dodgePct: 25,
      comboPct: 25,
      meterPct: 50,
    });
    expect(DIFFICULTIES.cm).toEqual({
      decisionIntervalTicks: 10,
      attackPct: 70,
      blockPct: 50,
      dodgePct: 55,
      comboPct: 60,
      meterPct: 80,
    });
    expect(DIFFICULTIES.pm).toEqual({
      decisionIntervalTicks: 5,
      attackPct: 85,
      blockPct: 70,
      dodgePct: 80,
      comboPct: 90,
      meterPct: 100,
    });
  });
});

describe('decideAi', () => {
  it('walks toward the opponent when far away', () => {
    const state = fightWithGap(600);
    const left = decideAi(state, 0, DIFFICULTIES.cm, createAiMemory(7));
    const right = decideAi(state, 1, DIFFICULTIES.cm, createAiMemory(7));
    expect(left.input.right).toBe(true);
    expect(left.input.left).toBe(false);
    expect(right.input.left).toBe(true);
  });

  it('presses an attack within one decision interval when in reach', () => {
    let state = fightWithGap(90);
    let memory = createAiMemory(3);
    let pressed = false;
    for (let i = 0; i < ALWAYS_ATTACK.decisionIntervalTicks; i++) {
      const decision = decideAi(state, 0, ALWAYS_ATTACK, memory);
      memory = decision.memory;
      pressed ||= decision.input.punch || decision.input.kick;
      state = stepMatch(state, [decision.input, decision.input]);
    }
    expect(pressed).toBe(true);
  });

  it('is deterministic for the same seed and state over 600 ticks', () => {
    const play = (): InputFrame[] => {
      let state = skipIntro(createMatch({ fighterIds: IDS, seed: 9 }));
      let memory = createAiMemory(5);
      const outputs: InputFrame[] = [];
      for (let i = 0; i < 600; i++) {
        const decision = decideAi(state, 0, DIFFICULTIES.cm, memory);
        memory = decision.memory;
        outputs.push(decision.input);
        state = stepMatch(state, [decision.input, decision.input]);
      }
      return outputs;
    };
    expect(play()).toEqual(play());
  });

  it('does not mutate its memory or state arguments', () => {
    const state = deepFreeze(fightWithGap(90));
    const memory = deepFreeze(createAiMemory(2));
    const before = JSON.stringify(memory);
    decideAi(state, 0, ALWAYS_ATTACK, memory);
    expect(JSON.stringify(memory)).toBe(before);
  });

  it('releases attack buttons on the tick after pressing so presses are rising edges', () => {
    let state = fightWithGap(90);
    let memory = createAiMemory(4);
    let previous = false;
    for (let i = 0; i < 120; i++) {
      const decision = decideAi(state, 0, ALWAYS_ATTACK, memory);
      memory = decision.memory;
      const held = decision.input.punch || decision.input.kick;
      expect(previous && held).toBe(false);
      previous = held;
      state = stepMatch(state, [decision.input, decision.input]);
    }
  });
});

describe('AI versus AI', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`finishes a cm match for seed ${seed} and lands more than one hit`, () => {
      let state = createMatch({ fighterIds: IDS, seed });
      let first = createAiMemory(seed);
      let second = createAiMemory(seed + 100);
      const events: GameEvent[] = [];
      for (let i = 0; i < TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
        const a = decideAi(state, 0, DIFFICULTIES.cm, first);
        const b = decideAi(state, 1, DIFFICULTIES.cm, second);
        first = a.memory;
        second = b.memory;
        state = stepMatch(state, [a.input, b.input]);
        events.push(...state.events);
      }
      expect(events.some((event) => event.type === 'matchEnd')).toBe(true);
      expect(events.filter((event) => event.type === 'hit').length).toBeGreaterThan(1);
    });
  }
});
