import { describe, expect, it } from 'vitest';
import { podiumCuePlace } from '../../src/app/stageSlot';

describe('podiumCuePlace', () => {
  it.each([
    [-0.25, 37.5],
    [0.25, 62.5],
    [0, 50],
    [0.64, 82],
  ])('puts a podium at anchor %d at %d percent across', (anchor, left) => {
    expect(podiumCuePlace(anchor).leftPercent).toBeCloseTo(left);
  });

  it('sits on the floor line, in the lower part of the screen', () => {
    expect(podiumCuePlace(0).topPercent).toBe(70);
  });
});
