import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, type DifficultyParams } from '../../src/core/ai/difficulty';
import {
  INTRO_TICKS,
  MAX_ROUNDS,
  ROUND_END_TICKS,
  ROUND_TICKS,
  SPECIAL_MAX,
  SUPER_MAX,
} from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type GameEvent, type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, skipIntro } from './helpers';

const IDS: [string, string] = ['mody', 'cyber'];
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
      decisionIntervalTicks: 36,
      attackPct: 25,
      blockPct: 5,
      dodgePct: 3,
      comboPct: 0,
      meterPct: 10,
      strafePct: 2,
      mashIntervalTicks: 20,
      safeHeedPct: 30,
      itemGreedPct: 25,
      reactionTicks: 24,
      pauseTicks: 40,
    });
    expect(DIFFICULTIES.mla).toEqual({
      decisionIntervalTicks: 18,
      attackPct: 48,
      blockPct: 20,
      dodgePct: 15,
      comboPct: 28,
      meterPct: 40,
      strafePct: 6,
      mashIntervalTicks: 14,
      safeHeedPct: 55,
      itemGreedPct: 50,
      reactionTicks: 10,
      pauseTicks: 0,
    });
    expect(DIFFICULTIES.cm).toEqual({
      decisionIntervalTicks: 14,
      attackPct: 67,
      blockPct: 22,
      dodgePct: 55,
      comboPct: 30,
      meterPct: 72,
      strafePct: 12,
      mashIntervalTicks: 10,
      safeHeedPct: 80,
      itemGreedPct: 75,
      reactionTicks: 9,
      pauseTicks: 0,
    });
    expect(DIFFICULTIES.pm).toEqual({
      decisionIntervalTicks: 12,
      attackPct: 68,
      blockPct: 40,
      dodgePct: 88,
      comboPct: 50,
      meterPct: 85,
      strafePct: 28,
      mashIntervalTicks: 7,
      safeHeedPct: 100,
      itemGreedPct: 95,
      reactionTicks: 9,
      pauseTicks: 0,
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

describe('AI uses the full kit', () => {
  const TRIALS = 20;
  const DODGE_TICKS = 40;
  const DODGE_GAP = 200;
  const KIT_TICKS = 300;

  /** True when the AI escaped the opponent's covering special without attacking to interrupt it. */
  function avoidsSpecial(params: DifficultyParams, seed: number): boolean {
    let state = fightWithGap(DODGE_GAP);
    const opponent = { ...state.fighters[1], special: SPECIAL_MAX };
    state = { ...state, fighters: [state.fighters[0], opponent] };
    let memory = createAiMemory(seed);
    let landed = false;
    for (let i = 0; i < DODGE_TICKS; i++) {
      const decision = decideAi(state, 0, params, memory);
      memory = decision.memory;
      const cast: InputFrame = { ...NO_INPUT, special: i === 0 };
      state = stepMatch(state, [decision.input, cast]);
      landed ||= state.events.some(
        (event) => event.type === 'hit' && event.moveId === 'cyber_special',
      );
    }
    return !landed && state.fighters[1].health === state.fighters[1].maxHealth;
  }

  function avoidedCount(params: DifficultyParams): number {
    let count = 0;
    for (let seed = 1; seed <= TRIALS; seed++) if (avoidsSpecial(params, seed)) count += 1;
    return count;
  }

  it('tier pm escapes a covering telegraph in at least 14 of 20 trials', () => {
    expect(avoidedCount(DIFFICULTIES.pm)).toBeGreaterThanOrEqual(14);
  });

  it('tier panchayat escapes a covering telegraph in at most 8 of 20 trials', () => {
    expect(avoidedCount(DIFFICULTIES.panchayat)).toBeLessThanOrEqual(8);
  });

  /** Plays the AI as side 0 against an idle opponent and returns every event. */
  function playAgainstIdle(state: MatchState, params: DifficultyParams): GameEvent[] {
    let memory = createAiMemory(11);
    let current = state;
    const events: GameEvent[] = [];
    for (let i = 0; i < KIT_TICKS; i++) {
      const decision = decideAi(current, 0, params, memory);
      memory = decision.memory;
      current = stepMatch(current, [decision.input, NO_INPUT]);
      events.push(...current.events);
    }
    return events;
  }

  function withMeters(gap: number, special: number, superMeter: number): MatchState {
    const state = fightWithGap(gap);
    const fighter = { ...state.fighters[0], special, super: superMeter };
    return { ...state, fighters: [fighter, state.fighters[1]] };
  }

  it('uses a full special in range when meterPct is 100', () => {
    const params = { ...DIFFICULTIES.pm, meterPct: 100 };
    const events = playAgainstIdle(withMeters(300, SPECIAL_MAX, 0), params);
    expect(events).toContainEqual({ type: 'specialStart', fighter: 0 });
  });

  it('prefers a full super over a full special when meterPct is 100', () => {
    const params = { ...DIFFICULTIES.pm, meterPct: 100 };
    const events = playAgainstIdle(withMeters(300, SPECIAL_MAX, SUPER_MAX), params);
    expect(events).toContainEqual({ type: 'superStart', fighter: 0 });
  });

  it('never fires a full meter when meterPct is 0', () => {
    const params = { ...DIFFICULTIES.pm, meterPct: 0 };
    const events = playAgainstIdle(withMeters(300, SPECIAL_MAX, SUPER_MAX), params);
    expect(events.some((event) => event.type === 'specialStart')).toBe(false);
    expect(events.some((event) => event.type === 'superStart')).toBe(false);
  });

  it('does not fire the special when the opponent is out of its zone', () => {
    const params = { ...DIFFICULTIES.pm, meterPct: 100, attackPct: 0 };
    const state = withMeters(1200, SPECIAL_MAX, 0);
    const decision = decideAi(state, 0, params, createAiMemory(1));
    expect(decision.input.special).toBe(false);
  });

  const MODY_FINISHERS = ['mody_finisher_a', 'mody_finisher_b'];
  const finisherHits = (events: GameEvent[]): number =>
    events.filter(
      (event) =>
        event.type === 'hit' && event.attacker === 0 && MODY_FINISHERS.includes(event.moveId),
    ).length;

  it('completes a signature sequence when comboPct is 100', () => {
    const params = { ...DIFFICULTIES.pm, attackPct: 100, comboPct: 100, meterPct: 0 };
    expect(finisherHits(playAgainstIdle(fightWithGap(90), params))).toBeGreaterThan(0);
  });

  it('never lands a finisher when comboPct is 0', () => {
    const params = { ...DIFFICULTIES.pm, attackPct: 100, comboPct: 0, meterPct: 0 };
    expect(finisherHits(playAgainstIdle(fightWithGap(90), params))).toBe(0);
  });

  it('holds parry against an attack in range when blockPct is 100', () => {
    const base = { ...DIFFICULTIES.cm, attackPct: 0, reactionTicks: 0 };
    const attacking = stepMatch(fightWithGap(90), [NO_INPUT, { ...NO_INPUT, punch: true }]);
    const blocks = decideAi(attacking, 0, { ...base, blockPct: 100 }, createAiMemory(1));
    const idle = decideAi(attacking, 0, { ...base, blockPct: 0 }, createAiMemory(1));
    expect(blocks.input.parry).toBe(true);
    expect(idle.input.parry).toBe(false);
  });
});
