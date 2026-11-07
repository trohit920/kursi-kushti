import { describe, expect, it } from 'vitest';
import { REMATCH_ARM_DELAY_MS, rematchPressCounts } from '../../src/ui/rematchGuard';

const SHOWN_AT = 1000;
const EARLY = SHOWN_AT + 350;
const LATE = SHOWN_AT + REMATCH_ARM_DELAY_MS;

describe('rematchPressCounts', () => {
  it.each([
    ['a finger or mouse on a list that opens early', EARLY, true, true, false, true],
    ['a key on a list that opens early', EARLY, false, true, false, false],
    ['a finger when something was held on arrival', EARLY, true, true, true, false],
    ['a finger on a list guarded against mashing', EARLY, true, false, false, false],
    ['a key once the quiet window has run', LATE, false, false, false, true],
    ['a finger once the quiet window has run', LATE, true, false, true, true],
  ])('%s', (_name, nowMs, byPointer, opensEarly, heldOnArrival, expected) => {
    const press = { quietSinceMs: SHOWN_AT, nowMs, byPointer, opensEarly, heldOnArrival };
    expect(rematchPressCounts(press)).toBe(expected);
  });

  it('counts nothing while the screen is not showing', () => {
    const press = {
      quietSinceMs: null,
      nowMs: LATE,
      byPointer: true,
      opensEarly: true,
      heldOnArrival: false,
    };
    expect(rematchPressCounts(press)).toBe(false);
  });
});
