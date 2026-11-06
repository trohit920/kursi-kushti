import { describe, expect, it } from 'vitest';
import { REMATCH_ARM_DELAY_MS, rematchArmed } from '../../src/ui/rematchGuard';

describe('rematchArmed', () => {
  it('waits 600 ms after the panel shows', () => {
    expect(REMATCH_ARM_DELAY_MS).toBe(600);
  });

  it.each([
    [1000, 1000, false],
    [1000, 1599, false],
    [1000, 1600, true],
    [1000, 5000, true],
  ])('shown at %i, now %i gives armed=%s', (shownAt, now, armed) => {
    expect(rematchArmed(shownAt, now)).toBe(armed);
  });

  it('is not armed when the panel has not been shown', () => {
    expect(rematchArmed(null, 99999)).toBe(false);
  });
});
