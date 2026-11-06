import { describe, expect, it } from 'vitest';
import { ROUND_TICKS } from '../../src/core/constants';
import { createMatch } from '../../src/core/match';
import type { MatchState } from '../../src/core/types';
import { calloutFor, healthFraction, timerSeconds } from '../../src/ui/hud';

/** Builds a match with phase and field overrides. */
function matchWith(overrides: Partial<MatchState>): MatchState {
  return { ...createMatch({ fighterIds: ['mody', 'cyber'], seed: 1 }), ...overrides };
}

/** Builds a round-end match with the given fighters KO'd. */
function roundEndWithKos(kos: readonly (0 | 1)[]): MatchState {
  const state = matchWith({ phase: 'roundEnd' });
  for (const side of kos) state.fighters[side].action = 'ko';
  return state;
}

describe('timerSeconds', () => {
  it.each([
    [ROUND_TICKS, 60],
    [61, 2],
    [60, 1],
    [1, 1],
    [0, 0],
    [-5, 0],
  ])('shows %i ticks as %i seconds', (ticks, seconds) => {
    expect(timerSeconds(ticks)).toBe(seconds);
  });
});

describe('healthFraction', () => {
  it.each([
    [1000, 1000, 1],
    [500, 1000, 0.5],
    [0, 1000, 0],
    [-10, 1000, 0],
    [1200, 1000, 1],
    [10, 0, 0],
  ])('maps %i of %i to %f', (health, max, fraction) => {
    expect(healthFraction(health, max)).toBe(fraction);
  });
});

describe('calloutFor', () => {
  it('announces the round during the intro', () => {
    expect(calloutFor(matchWith({ phase: 'intro', round: 2 }))).toBe('ROUND 2');
  });

  it('shows FIGHT only at the very start of the fight', () => {
    expect(calloutFor(matchWith({ phase: 'fight', roundTicksLeft: ROUND_TICKS }))).toBe('FIGHT!');
    expect(calloutFor(matchWith({ phase: 'fight', roundTicksLeft: ROUND_TICKS - 500 }))).toBeNull();
  });

  it('calls a single KO, a double KO and a timeout', () => {
    expect(calloutFor(roundEndWithKos([1]))).toBe('KO!');
    expect(calloutFor(roundEndWithKos([0, 1]))).toBe('DOUBLE KO!');
    expect(calloutFor(roundEndWithKos([]))).toBe('TIME!');
  });

  it('leaves the end of the match to the results screen', () => {
    expect(calloutFor(matchWith({ phase: 'matchEnd' }))).toBeNull();
  });
});

describe('calloutFor in a single-fall fight', () => {
  it('shows the label instead of the round number during the intro, and FIGHT! after', () => {
    const match = createMatch({ fighterIds: ['mody', 'cyber'], seed: 1, maxRounds: 1 });
    expect(calloutFor(match, 'Fight 2 of 5')).toBe('Fight 2 of 5');
    expect(calloutFor({ ...match, phase: 'fight' }, 'Fight 2 of 5')).toBe('FIGHT!');
  });
});
