import { describe, expect, it } from 'vitest';
import {
  type DeadlineClock,
  MatchStartTimeoutError,
  START_HARD_LIMIT_MS,
  START_SILENCE_MS,
  withStartDeadline,
} from '../../src/app/startDeadline';

/** Timers the test fires by hand, a clock they move, a page it can hide, and work that reports. */
function fakeClock(): DeadlineClock & {
  fire(stepJustFinished?: boolean): void;
  pending(): number;
  hidden: boolean;
} {
  const waiting = new Map<number, { callback: () => void; delayMs: number }>();
  let next = 1;
  let time = 0;
  let lastProgress = 0;
  return {
    hidden: false,
    now: () => time,
    lastProgressMs: () => lastProgress,
    set: (callback, delayMs) => {
      waiting.set(next, { callback, delayMs });
      next += 1;
      return next - 1;
    },
    clear: (handle) => {
      waiting.delete(handle);
    },
    isHidden() {
      return this.hidden;
    },
    fire: (stepJustFinished = false) => {
      const due = [...waiting.values()];
      waiting.clear();
      for (const { callback, delayMs } of due) {
        time += delayMs;
        if (stepJustFinished) lastProgress = time;
        callback();
      }
    },
    pending: () => waiting.size,
  };
}

const NEVER = new Promise<never>(() => undefined);

describe('withStartDeadline', () => {
  it('gives the work its result and clears the timer', async () => {
    const clock = fakeClock();
    await expect(withStartDeadline(Promise.resolve(7), clock)).resolves.toBe(7);
    expect(clock.pending()).toBe(0);
  });

  it('passes on the work failing', async () => {
    const clock = fakeClock();
    await expect(withStartDeadline(Promise.reject(new RangeError('x')), clock)).rejects.toThrow(
      RangeError,
    );
    expect(clock.pending()).toBe(0);
  });

  it('fails with a named error when nothing moves for the silence limit', async () => {
    const clock = fakeClock();
    const started = withStartDeadline(NEVER, clock);
    clock.fire();
    await expect(started).rejects.toThrow(MatchStartTimeoutError);
    expect(clock.now()).toBe(START_SILENCE_MS);
  });

  it('does not count time in a hidden tab', async () => {
    const clock = fakeClock();
    clock.hidden = true;
    const started = withStartDeadline(NEVER, clock);
    clock.fire();
    expect(clock.pending()).toBe(1);
    clock.hidden = false;
    clock.fire();
    await expect(started).rejects.toThrow(MatchStartTimeoutError);
  });

  it('keeps waiting on a slow phone while steps are still advancing', async () => {
    const clock = fakeClock();
    let failed = false;
    withStartDeadline(NEVER, clock).catch(() => {
      failed = true;
    });
    clock.fire(true);
    clock.fire(true);
    await Promise.resolve();
    expect(clock.now()).toBeGreaterThan(START_SILENCE_MS);
    expect(clock.pending()).toBe(1);
    expect(failed).toBe(false);
  });

  it('still fails when steps stop partway', async () => {
    const clock = fakeClock();
    const started = withStartDeadline(NEVER, clock);
    clock.fire(true);
    clock.fire();
    await expect(started).rejects.toThrow(MatchStartTimeoutError);
  });

  it('gives up at the hard limit however busy the steps look', async () => {
    const clock = fakeClock();
    const started = withStartDeadline(NEVER, clock);
    let settled = false;
    started.catch(() => {
      settled = true;
    });
    for (let i = 0; i < 40 && !settled; i += 1) {
      clock.fire(true);
      await Promise.resolve();
    }
    await expect(started).rejects.toThrow(MatchStartTimeoutError);
    expect(clock.now()).toBeLessThanOrEqual(START_HARD_LIMIT_MS);
  });
});
