import { describe, expect, it } from 'vitest';
import { nextRandom, randomInt } from '../../src/core/rng';

const SAMPLE_COUNT = 100;
const DRAW_COUNT = 1000;
const DIE_SIDES = 6;
const SEED_A = 42;
const SEED_B = 43;
const MAX_UINT32 = 4294967295;

function sequence(seed: number, count: number): number[] {
  const values: number[] = [];
  let state = seed;
  for (let i = 0; i < count; i++) {
    const draw = nextRandom(state);
    values.push(draw.value);
    state = draw.state;
  }
  return values;
}

describe('rng', () => {
  it('repeats the same first 100 values for the same seed', () => {
    expect(sequence(SEED_A, SAMPLE_COUNT)).toEqual(sequence(SEED_A, SAMPLE_COUNT));
  });

  it('differs for different seeds', () => {
    expect(sequence(SEED_A, SAMPLE_COUNT)).not.toEqual(sequence(SEED_B, SAMPLE_COUNT));
  });

  it('returns unsigned 32-bit integers', () => {
    for (const value of sequence(SEED_A, SAMPLE_COUNT)) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(MAX_UINT32);
    }
  });

  it('keeps randomInt(s, 6) within 0..5 over 1000 draws', () => {
    let state = SEED_A;
    for (let i = 0; i < DRAW_COUNT; i++) {
      const draw = randomInt(state, DIE_SIDES);
      expect(draw.value).toBeGreaterThanOrEqual(0);
      expect(draw.value).toBeLessThan(DIE_SIDES);
      state = draw.state;
    }
  });
});
