import { describe, expect, it } from 'vitest';
import { RAIN_CEILING, RAIN_FLOOR, rainDropHeight } from '../../src/render/arenas/rainMath';

describe('rainDropHeight', () => {
  it('always stays between the floor and the ceiling', () => {
    for (let clock = 0; clock < 500; clock += 3.7) {
      for (const offset of [0, 0.25, 0.5, 0.99]) {
        const height = rainDropHeight(offset, clock);
        expect(height).toBeGreaterThanOrEqual(RAIN_FLOOR);
        expect(height).toBeLessThanOrEqual(RAIN_CEILING);
      }
    }
  });

  it('falls as time passes and wraps back to the top', () => {
    expect(rainDropHeight(0.5, 1)).toBeLessThan(rainDropHeight(0.5, 0));
    const heights = Array.from({ length: 200 }, (_, tick) => rainDropHeight(0.1, tick));
    const rises = heights.filter((height, index) => height > (heights[index - 1] ?? height));
    expect(rises.length).toBeGreaterThan(0);
  });

  it('spreads drops by their offset', () => {
    expect(rainDropHeight(0.2, 0)).not.toBe(rainDropHeight(0.7, 0));
  });
});
