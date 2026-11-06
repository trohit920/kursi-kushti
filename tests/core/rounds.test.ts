import { describe, expect, it } from 'vitest';
import {
  INTRO_TICKS,
  MAX_HEALTH,
  MAX_ROUNDS,
  ROUND_END_TICKS,
  ROUND_TICKS,
  START_X,
} from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const RIGHT: InputFrame = { ...NO_INPUT, right: true };
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const ARBITRARY_TICKS = 5;
const HIGHER_HEALTH = 600;
const LOWER_HEALTH = 300;

const fresh = () => createMatch({ fighterIds: ['a', 'b'], seed: SEED });
const fighting = () => skipIntro(fresh());

/** Steps through one tick that ends the round with the given winner. */
function finishRoundWith(state: MatchState, winner: 0 | 1 | null): MatchState {
  const next = structuredClone(state);
  if (winner === 0) next.fighters[1].health = 0;
  else if (winner === 1) next.fighters[0].health = 0;
  else next.roundTicksLeft = 1;
  return stepMatch(next, IDLE);
}

/** Plays out the round-end pause and the following intro so the next fight begins. */
function toNextFight(state: MatchState): MatchState {
  return skipIntro(run(state, IDLE, ROUND_END_TICKS));
}

describe('intro', () => {
  it('starts in intro with a full timer', () => {
    const state = fresh();
    expect(state.phase).toBe('intro');
    expect(state.roundTicksLeft).toBe(ROUND_TICKS);
  });

  it('ignores inputs and does not count down until the fight starts', () => {
    const state = run(fresh(), [RIGHT, RIGHT], INTRO_TICKS - 1);
    expect(state.phase).toBe('intro');
    expect(state.fighters[0].x).toBe(START_X[0]);
    expect(state.roundTicksLeft).toBe(ROUND_TICKS);
    const started = stepMatch(state, IDLE);
    expect(started.phase).toBe('fight');
    expect(started.events).toEqual([{ type: 'roundStart' }]);
    expect(stepMatch(started, IDLE).roundTicksLeft).toBe(ROUND_TICKS - 1);
  });
});

describe('knockout', () => {
  it('ends the round, marks the KO and awards the winner a point', () => {
    const state = finishRoundWith(fighting(), 0);
    expect(state.phase).toBe('roundEnd');
    expect(state.fighters[1].action).toBe('ko');
    expect(state.roundWins).toEqual([1, 0]);
    expect(state.events).toContainEqual({ type: 'ko', fighter: 1 });
    expect(state.events).toContainEqual({ type: 'roundEnd', winner: 0 });
  });

  it('treats a double KO on one tick as a draw with no point', () => {
    const start = fighting();
    start.fighters[0].health = 0;
    start.fighters[1].health = 0;
    const state = stepMatch(start, IDLE);
    expect(state.roundWins).toEqual([0, 0]);
    expect(state.events).toContainEqual({ type: 'roundEnd', winner: null });
  });
});

describe('timeout', () => {
  it('gives the round to the fighter with the higher health share', () => {
    const start = fighting();
    start.fighters[0].health = LOWER_HEALTH;
    start.fighters[1].health = HIGHER_HEALTH;
    const state = finishRoundWith(start, null);
    expect(state.roundWins).toEqual([0, 1]);
  });

  it('compares shares of maxHealth, not raw health', () => {
    const start = fighting();
    start.fighters[0].maxHealth = MAX_HEALTH * 2;
    start.fighters[0].health = MAX_HEALTH;
    start.fighters[1].health = MAX_HEALTH - 1;
    const state = finishRoundWith(start, null);
    expect(state.roundWins).toEqual([0, 1]);
  });

  it('draws on an equal share', () => {
    const state = finishRoundWith(fighting(), null);
    expect(state.roundWins).toEqual([0, 0]);
    expect(state.events).toContainEqual({ type: 'roundEnd', winner: null });
  });
});

describe('match flow', () => {
  it('runs a third round at 1-1', () => {
    let state = toNextFight(finishRoundWith(fighting(), 0));
    expect(state.round).toBe(2);
    state = toNextFight(finishRoundWith(state, 1));
    expect(state.round).toBe(3);
    expect(state.phase).toBe('fight');
    expect(state.roundWins).toEqual([1, 1]);
  });

  it('ends the match after two wins', () => {
    let state = toNextFight(finishRoundWith(fighting(), 1));
    state = run(finishRoundWith(state, 1), IDLE, ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(1);
    expect(state.isDraw).toBe(false);
    expect(state.events).toContainEqual({ type: 'matchEnd', winner: 1 });
  });

  it('resets health and positions for a new round but keeps round wins', () => {
    const start = fighting();
    start.fighters[0].x = 900;
    const state = toNextFight(finishRoundWith(start, 0));
    expect(state.fighters[0].x).toBe(START_X[0]);
    expect(state.fighters[1].health).toBe(MAX_HEALTH);
    expect(state.fighters[1].action).toBe('idle');
    expect(state.roundWins).toEqual([1, 0]);
    expect(state.roundTicksLeft).toBe(ROUND_TICKS);
  });

  it('declares a draw at the round limit with equal wins', () => {
    let state = fighting();
    for (let round = 1; round < MAX_ROUNDS; round++) {
      state = toNextFight(finishRoundWith(state, null));
    }
    state = run(finishRoundWith(state, null), IDLE, ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.isDraw).toBe(true);
    expect(state.winner).toBeNull();
  });

  it('gives the match to the player with more wins at the round limit', () => {
    let state = toNextFight(finishRoundWith(fighting(), 0));
    for (let round = 2; round < MAX_ROUNDS; round++) {
      state = toNextFight(finishRoundWith(state, null));
    }
    expect(state.round).toBe(MAX_ROUNDS);
    state = run(finishRoundWith(state, null), IDLE, ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(0);
    expect(state.isDraw).toBe(false);
  });

  it('changes nothing but the tick once the match has ended', () => {
    let state = toNextFight(finishRoundWith(fighting(), 0));
    state = run(finishRoundWith(state, 0), IDLE, ROUND_END_TICKS);
    const later = run(state, [RIGHT, RIGHT], ARBITRARY_TICKS);
    expect(later).toEqual({ ...state, tick: state.tick + ARBITRARY_TICKS, events: [] });
  });
});

describe('purity across phases', () => {
  it('steps a deep-frozen fight, round-end and intro state without mutating it', () => {
    const ended = finishRoundWith(fighting(), 0);
    for (const state of [fighting(), ended, run(ended, IDLE, ROUND_END_TICKS)]) {
      const frozen = deepFreeze(state);
      const next = stepMatch(frozen, [RIGHT, RIGHT]);
      expect(next).toEqual(JSON.parse(JSON.stringify(next)));
      expect(next.tick).toBe(frozen.tick + 1);
    }
  });
});

describe('round-end freeze', () => {
  it('keeps fighters still during the round-end pause', () => {
    const ended = finishRoundWith(fighting(), 0);
    const later = run(ended, [RIGHT, RIGHT], ARBITRARY_TICKS);
    expect(later.fighters).toEqual(ended.fighters);
  });
});
