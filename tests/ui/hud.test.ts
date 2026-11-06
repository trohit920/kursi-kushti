import { describe, expect, it } from 'vitest';
import { ROUND_TICKS } from '../../src/core/constants';
import { createMatch } from '../../src/core/match';
import type { MatchState } from '../../src/core/types';
import { calloutFor, healthFraction, matchResultText, timerSeconds } from '../../src/ui/hud';

const NAMES: [string, string] = ['Red', 'Blue'];

/** Builds a match with phase and field overrides. */
function matchWith(overrides: Partial<MatchState>): MatchState {
  return { ...createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: 1 }), ...overrides };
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

  it('leaves the end of the match to the panel', () => {
    expect(calloutFor(matchWith({ phase: 'matchEnd' }))).toBeNull();
  });
});

describe('matchResultText', () => {
  it('names the winner or calls a draw', () => {
    expect(matchResultText(matchWith({ winner: 0 }), NAMES)).toBe('Red wins!');
    expect(matchResultText(matchWith({ winner: 1 }), NAMES)).toBe('Blue wins!');
    expect(matchResultText(matchWith({ winner: null, isDraw: true }), NAMES)).toBe("It's a draw!");
  });
});
