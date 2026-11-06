import { describe, expect, it } from 'vitest';
import {
  type DeadlineClock,
  MatchStartTimeoutError,
  START_DEADLINE_MS,
  withStartDeadline,
} from '../../src/app/startDeadline';

/** Timers the test fires by hand, and a page it can hide. */
function fakeClock(): DeadlineClock & { fire(): void; pending(): number; hidden: boolean } {
  const waiting = new Map<number, () => void>();
  let next = 1;
  return {
    hidden: false,
    set: (callback, delayMs) => {
      expect(delayMs).toBe(START_DEADLINE_MS);
      waiting.set(next, callback);
      next += 1;
      return next - 1;
    },
    clear: (handle) => {
      waiting.delete(handle);
    },
    isHidden() {
      return this.hidden;
    },
    fire: () => {
      const due = [...waiting.values()];
      waiting.clear();
      for (const callback of due) callback();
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

  it('fails with a named error when stuck', async () => {
    const clock = fakeClock();
    const started = withStartDeadline(NEVER, clock);
    clock.fire();
    await expect(started).rejects.toThrow(MatchStartTimeoutError);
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
});
