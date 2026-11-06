import { describe, expect, it } from 'vitest';
import { quietSinceAfterKey, REMATCH_ARM_DELAY_MS, rematchArmed } from '../../src/ui/rematchGuard';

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

describe('quietSinceAfterKey', () => {
  it('restarts the quiet window on a key pressed while arming', () => {
    expect(quietSinceAfterKey(1000, 1400)).toBe(1400);
    expect(quietSinceAfterKey(1400, 1999)).toBe(1999);
  });

  it('keeps armed buttons armed: a press afterwards is a real choice', () => {
    expect(quietSinceAfterKey(1000, 1600)).toBe(1000);
    expect(quietSinceAfterKey(1000, 9000)).toBe(1000);
  });

  it('stays null while the panel is not showing', () => {
    expect(quietSinceAfterKey(null, 1400)).toBeNull();
  });

  it('never arms under a mash, and arms 600 ms after the last press', () => {
    let quietSince: number | null = 0;
    for (let now = 100; now <= 5000; now += 100) {
      quietSince = quietSinceAfterKey(quietSince, now);
      expect(rematchArmed(quietSince, now)).toBe(false);
    }
    expect(rematchArmed(quietSince, 5000 + REMATCH_ARM_DELAY_MS - 1)).toBe(false);
    expect(rematchArmed(quietSince, 5000 + REMATCH_ARM_DELAY_MS)).toBe(true);
  });
});
