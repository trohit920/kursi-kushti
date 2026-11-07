import { describe, expect, it } from 'vitest';
import {
  arrivalOpensEarly,
  EARLY_PRESS_MIN_MS,
  QUIET_BEFORE_ARRIVAL_MS,
  quietSinceAfterKey,
  REMATCH_ARM_DELAY_MS,
  rematchPressCounts,
} from '../../src/ui/rematchGuard';

const SHOWN_AT = 1000;
const EARLY = SHOWN_AT + 350;
const LATE = SHOWN_AT + REMATCH_ARM_DELAY_MS;

describe('rematchPressCounts', () => {
  it.each([
    ['a finger or mouse on a list open to it', EARLY, true, true, true],
    ['a key on a list open to fingers', EARLY, false, true, false],
    ['a finger on a list that arrived closed', EARLY, true, false, false],
    ['a key once the quiet window has run', LATE, false, false, true],
    ['a finger once the quiet window has run', LATE, true, false, true],
  ])('%s', (_name, nowMs, byPointer, openEarly, expected) => {
    const press = {
      quietSinceMs: SHOWN_AT,
      nowMs,
      byPointer,
      openEarly,
      arrivedMs: SHOWN_AT,
      pressBeganMs: nowMs,
    };
    expect(rematchPressCounts(press)).toBe(expected);
  });

  it('counts nothing while the screen is not showing', () => {
    const press = {
      quietSinceMs: null,
      nowMs: LATE,
      byPointer: true,
      openEarly: true,
      arrivedMs: SHOWN_AT,
      pressBeganMs: LATE,
    };
    expect(rematchPressCounts(press)).toBe(false);
  });

  it('does not take a press that began on the heels of the arrival, as a mash would', () => {
    const press = {
      quietSinceMs: SHOWN_AT,
      nowMs: SHOWN_AT + EARLY_PRESS_MIN_MS,
      byPointer: true,
      openEarly: true,
      arrivedMs: SHOWN_AT,
      pressBeganMs: SHOWN_AT + EARLY_PRESS_MIN_MS - 1,
    };
    expect(rematchPressCounts(press)).toBe(false);
    expect(rematchPressCounts({ ...press, pressBeganMs: SHOWN_AT + EARLY_PRESS_MIN_MS })).toBe(
      true,
    );
  });
});

describe('arrivalOpensEarly', () => {
  const quiet = {
    nowMs: SHOWN_AT,
    lastPressMs: SHOWN_AT - QUIET_BEFORE_ARRIVAL_MS,
    arrivedByClick: false,
    held: false,
  };

  it('opens after a quiet moment', () => {
    expect(arrivalOpensEarly(quiet)).toBe(true);
    expect(arrivalOpensEarly({ ...quiet, lastPressMs: null })).toBe(true);
  });

  it('stays closed when the game brought the screen up during a mash', () => {
    expect(arrivalOpensEarly({ ...quiet, lastPressMs: SHOWN_AT - 125 })).toBe(false);
  });

  it('opens when the press just made is what brought the screen up', () => {
    expect(arrivalOpensEarly({ ...quiet, lastPressMs: SHOWN_AT - 80, arrivedByClick: true })).toBe(
      true,
    );
  });

  it('stays closed with anything held, however it arrived', () => {
    expect(arrivalOpensEarly({ ...quiet, held: true })).toBe(false);
    expect(arrivalOpensEarly({ ...quiet, held: true, arrivedByClick: true })).toBe(false);
  });
});

describe('the quiet window under a mash', () => {
  it('keeps restarting at 8 presses a second, and ends 600 ms after the last', () => {
    const tapMs = 125;
    let quietSince: number | null = SHOWN_AT;
    for (let now = SHOWN_AT + tapMs; now < SHOWN_AT + 3000; now += tapMs) {
      quietSince = quietSinceAfterKey(quietSince, now);
      expect(
        rematchPressCounts({
          quietSinceMs: quietSince,
          nowMs: now,
          byPointer: true,
          openEarly: false,
          arrivedMs: SHOWN_AT,
          pressBeganMs: now,
        }),
      ).toBe(false);
    }
    expect(quietSince).toBeGreaterThan(SHOWN_AT + 2800);
    const last = quietSince ?? 0;
    const press = {
      quietSinceMs: last,
      byPointer: true,
      openEarly: false,
      arrivedMs: SHOWN_AT,
    };
    const after = last + REMATCH_ARM_DELAY_MS;
    expect(rematchPressCounts({ ...press, nowMs: after - 1, pressBeganMs: after - 1 })).toBe(false);
    expect(rematchPressCounts({ ...press, nowMs: after, pressBeganMs: after })).toBe(true);
  });
});
