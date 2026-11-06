import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES, type DifficultyParams } from '../../src/core/ai/difficulty';
import { INTRO_TICKS, MAX_ROUNDS, ROUND_END_TICKS, ROUND_TICKS } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  type AttackButton,
  type GameEvent,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { skipIntro } from './helpers';

const TICK_BUDGET = MAX_ROUNDS * (INTRO_TICKS + ROUND_TICKS + ROUND_END_TICKS);
const COMBO_PM: DifficultyParams = {
  ...DIFFICULTIES.pm,
  attackPct: 100,
  comboPct: 100,
  meterPct: 0,
};
const COMBO_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const COMBO_TICKS = 400;
const GAP = 90;
const MIDDLE = 800;

/** The other fighter, so each fighter is tried against a different opponent. */
function opponentOf(id: string): string {
  return id === 'bhashan' ? 'dashboard' : 'bhashan';
}

/** Plays the pm AI as side 0 against an idle opponent; returns the finisher ids it landed. */
function finishersLanded(id: string, seed: number): Set<string> {
  let state = skipIntro(createMatch({ fighterIds: [id, opponentOf(id)], seed }));
  state = {
    ...state,
    fighters: [
      { ...state.fighters[0], x: MIDDLE - GAP / 2 },
      { ...state.fighters[1], x: MIDDLE + GAP / 2 },
    ],
  };
  let memory = createAiMemory(seed);
  const landed = new Set<string>();
  for (let i = 0; i < COMBO_TICKS; i++) {
    const decision = decideAi(state, 0, COMBO_PM, memory);
    memory = decision.memory;
    state = stepMatch(state, [decision.input, NO_INPUT]);
    for (const event of state.events) {
      if (event.type === 'hit' && event.attacker === 0) landed.add(event.moveId);
    }
  }
  return landed;
}

describe('AI signature sequences', () => {
  const cases = ['bhashan', 'dashboard'].flatMap((id) =>
    [0, 1].map((index) => [id, index] as const),
  );

  it.each(cases)('%s sequence %i lands its own finisher in some fixed seed', (id, index) => {
    const finisher = getFighterDef(id).combos[index]?.finisherMoveId ?? '';
    const seen = COMBO_SEEDS.some((seed) => finishersLanded(id, seed).has(finisher));
    expect(seen).toBe(true);
  });
});

/** A scripted human as side 0: walks in, then plays the fighter's first signature sequence. */
function human(state: MatchState): InputFrame {
  const me = state.fighters[0];
  const foe = state.fighters[1];
  const sequence: AttackButton[] = getFighterDef(me.id).combos[0].sequence;
  const reach = getMove('punch').reach;
  const idle = me.action === 'idle' || me.action === 'walk' || me.action === 'jump';
  const busy = me.attack !== null;
  if (!idle && !busy) return { ...NO_INPUT };
  if (!busy && me.chain.length === 0 && Math.abs(foe.x - me.x) > reach - 20) {
    return { ...NO_INPUT, right: foe.x > me.x, left: foe.x < me.x };
  }
  const next = sequence[me.chain.length];
  const attack = me.attack;
  const cancelable = attack?.connected === true && attack.frame >= getMove(attack.moveId).startup;
  if (next === undefined || (busy && !cancelable)) return { ...NO_INPUT };
  const held = me.previousInput[next];
  return { ...NO_INPUT, [next]: !held };
}

interface HumanRun {
  events: GameEvent[];
  state: MatchState;
}

/** Plays the scripted human against the pm AI for a number of ticks. */
function humanVersusPm(seed: number, ticks: number, stopAtMatchEnd: boolean): HumanRun {
  let state = createMatch({ fighterIds: ['bhashan', 'dashboard'], seed });
  let memory = createAiMemory(seed + 100);
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const ai = decideAi(state, 1, DIFFICULTIES.pm, memory);
    memory = ai.memory;
    state = stepMatch(state, [human(state), ai.input]);
    events.push(...state.events);
    if (stopAtMatchEnd && state.phase === 'matchEnd') break;
  }
  return { events, state };
}

describe('a human can beat pm', () => {
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const FIGHT_TICKS = 1500;
  const MIN_FINISHER_SEEDS = 6;

  const humanHits = (events: GameEvent[]): GameEvent[] =>
    events.filter((event) => event.type === 'hit' && event.attacker === 0);

  it('lands hits in every seed and guard-breaking finishers in most', () => {
    let finisherSeeds = 0;
    for (const seed of SEEDS) {
      const hits = humanHits(humanVersusPm(seed, INTRO_TICKS + FIGHT_TICKS, false).events);
      expect(hits.length).toBeGreaterThan(0);
      const finisher = hits.some(
        (event) => event.type === 'hit' && getMove(event.moveId).guardBreak,
      );
      if (finisher) finisherSeeds += 1;
    }
    expect(finisherSeeds).toBeGreaterThanOrEqual(MIN_FINISHER_SEEDS);
  });

  it('lowers the AI health in every round of a full match', () => {
    let state = createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: 3 });
    let memory = createAiMemory(103);
    const healthAtRoundEnd: number[] = [];
    for (let i = 0; i < TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
      const ai = decideAi(state, 1, DIFFICULTIES.pm, memory);
      memory = ai.memory;
      state = stepMatch(state, [human(state), ai.input]);
      if (state.events.some((event) => event.type === 'roundEnd')) {
        healthAtRoundEnd.push(state.fighters[1].health);
      }
    }
    expect(state.phase).toBe('matchEnd');
    expect(healthAtRoundEnd.length).toBeGreaterThan(1);
    for (const health of healthAtRoundEnd) expect(health).toBeLessThan(state.fighters[1].maxHealth);
  });
});

describe('pm versus pm', () => {
  const SEEDS = [1, 2, 3, 4, 5];
  const MIN_HITS = 10;
  const MAX_PARRY_SHARE_PCT = 50;
  const MIN_DECIDED_SEEDS = 4;
  const PERCENT = 100;
  const MATCHUPS: Array<[string, [string, string]]> = [
    ['bhashan vs dashboard', ['bhashan', 'dashboard']],
    ['bhashan mirror', ['bhashan', 'bhashan']],
  ];

  interface Result {
    events: GameEvent[];
    state: MatchState;
    parryTicks: [number, number];
    fightTicks: number;
  }

  function play(ids: [string, string], seed: number): Result {
    let state = createMatch({ fighterIds: ids, seed });
    let first = createAiMemory(seed);
    let second = createAiMemory(seed + 100);
    const events: GameEvent[] = [];
    const parryTicks: [number, number] = [0, 0];
    let fightTicks = 0;
    for (let i = 0; i < TICK_BUDGET && state.phase !== 'matchEnd'; i++) {
      const a = decideAi(state, 0, DIFFICULTIES.pm, first);
      const b = decideAi(state, 1, DIFFICULTIES.pm, second);
      first = a.memory;
      second = b.memory;
      if (state.phase === 'fight') {
        fightTicks += 1;
        parryTicks[0] += Number(a.input.parry);
        parryTicks[1] += Number(b.input.parry);
      }
      state = stepMatch(state, [a.input, b.input]);
      events.push(...state.events);
    }
    return { events, state, parryTicks, fightTicks };
  }

  it.each(MATCHUPS)('%s finishes, fights, and does not turtle', (_name, ids) => {
    let decided = 0;
    for (const seed of SEEDS) {
      const result = play(ids, seed);
      expect(result.state.phase).toBe('matchEnd');
      const hits = result.events.filter((event) => event.type === 'hit').length;
      expect(hits).toBeGreaterThanOrEqual(MIN_HITS);
      for (const ticks of result.parryTicks) {
        expect((ticks * PERCENT) / result.fightTicks).toBeLessThan(MAX_PARRY_SHARE_PCT);
      }
      const roundEnds = result.events.filter((event) => event.type === 'roundEnd');
      const knockedOut = result.events.filter((event) => event.type === 'ko').length;
      const wonOnHealth = roundEnds.filter((event) => event.winner !== null).length;
      expect(knockedOut + wonOnHealth).toBeGreaterThan(0);
      if (!result.state.isDraw) decided += 1;
    }
    expect(decided).toBeGreaterThanOrEqual(MIN_DECIDED_SEEDS);
  });
});
