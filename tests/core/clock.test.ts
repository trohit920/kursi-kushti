import { describe, expect, it } from 'vitest';
import { advanceClock, createClock } from '../../src/core/clock';
import { MAX_STEPS_PER_FRAME, MS_PER_SECOND, TICKS_PER_SECOND } from '../../src/core/constants';

const STEP_MS = MS_PER_SECOND / TICKS_PER_SECOND;
const SHORT_FRAME_MS = 9;
const STALL_MS = 10000;
const NEGATIVE_MS = -50;

describe('clock', () => {
  it('gives one step for exactly one tick of time', () => {
    expect(advanceClock(createClock(), STEP_MS).steps).toBe(1);
  });

  it('carries leftover time: 9 ms twice gives 0 then 1 step', () => {
    const first = advanceClock(createClock(), SHORT_FRAME_MS);
    const second = advanceClock(first.clock, SHORT_FRAME_MS);
    expect(first.steps).toBe(0);
    expect(second.steps).toBe(1);
  });

  it('caps a stall at MAX_STEPS_PER_FRAME and drops the backlog', () => {
    const stalled = advanceClock(createClock(), STALL_MS);
    expect(stalled.steps).toBe(MAX_STEPS_PER_FRAME);
    expect(advanceClock(stalled.clock, 0).steps).toBe(0);
  });

  it('gives 0 steps for negative elapsed time', () => {
    expect(advanceClock(createClock(), NEGATIVE_MS).steps).toBe(0);
  });

  it('does not mutate the input clock', () => {
    const clock = createClock();
    advanceClock(clock, SHORT_FRAME_MS);
    expect(clock).toEqual({ carry: 0 });
  });
});
