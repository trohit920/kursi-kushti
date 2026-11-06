import { describe, expect, it } from 'vitest';
import { CHEER_MAX, crowdHop, decayCheer, RESTING_CROWD } from '../../src/render/crowd';

const SEATS = 186;

describe('crowdHop', () => {
  it('never pushes anyone below their seat', () => {
    for (let seat = 0; seat < SEATS; seat++) {
      for (let clock = 0; clock < 300; clock += 7) {
        expect(crowdHop(seat, clock, 0, false)).toBeGreaterThanOrEqual(0);
        expect(crowdHop(seat, clock, CHEER_MAX, false)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('hops higher when the crowd is cheering', () => {
    const highest = (cheer: number): number =>
      Math.max(...Array.from({ length: 200 }, (_, clock) => crowdHop(5, clock, cheer, false)));
    expect(highest(CHEER_MAX)).toBeGreaterThan(highest(RESTING_CROWD) * 2);
  });

  it('runs as a wave: neighbours are out of step', () => {
    expect(crowdHop(0, 40, 0, false)).not.toBeCloseTo(crowdHop(9, 40, 0, false));
  });

  it('holds still under reduced motion', () => {
    expect(crowdHop(3, 40, CHEER_MAX, true)).toBe(0);
  });

  it('is deterministic', () => {
    expect(crowdHop(3, 40, 0.5, false)).toBe(crowdHop(3, 40, 0.5, false));
  });
});

describe('decayCheer', () => {
  it('fades toward rest without going below it', () => {
    const faded = decayCheer(CHEER_MAX, 10);
    expect(faded).toBeLessThan(CHEER_MAX);
    expect(decayCheer(faded, 100000)).toBe(RESTING_CROWD);
  });
});
