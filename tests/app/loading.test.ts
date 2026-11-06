import { describe, expect, it } from 'vitest';
import { LOADING_DELAY_MS, LoadingGate, type LoadingTimers } from '../../src/app/loadingGate';

/** Timers the test runs by hand. */
function fakeTimers(): LoadingTimers & { fire(): void; pending(): number } {
  const waiting = new Map<number, () => void>();
  let next = 1;
  return {
    set: (callback) => {
      const handle = next++;
      waiting.set(handle, callback);
      return handle;
    },
    clear: (handle) => {
      waiting.delete(handle);
    },
    fire: () => {
      const due = [...waiting.values()];
      waiting.clear();
      for (const callback of due) callback();
    },
    pending: () => waiting.size,
  };
}

describe('LoadingGate', () => {
  it('waits about 150 ms before asking for the screen', () => {
    expect(LOADING_DELAY_MS).toBe(150);
  });

  it('shows nothing when the match is ready in time', () => {
    const timers = fakeTimers();
    const log: string[] = [];
    const gate = new LoadingGate(
      timers,
      () => log.push('show'),
      () => log.push('hide'),
    );
    gate.begin();
    gate.end();
    expect(timers.pending()).toBe(0);
    timers.fire();
    expect(log).toEqual([]);
  });

  it('shows the screen when the match is late, and takes it down once', () => {
    const timers = fakeTimers();
    const log: string[] = [];
    const gate = new LoadingGate(
      timers,
      () => log.push('show'),
      () => log.push('hide'),
    );
    gate.begin();
    timers.fire();
    expect(log).toEqual(['show']);
    gate.end();
    gate.end();
    expect(log).toEqual(['show', 'hide']);
  });

  it('starts over for the next match', () => {
    const timers = fakeTimers();
    const log: string[] = [];
    const gate = new LoadingGate(
      timers,
      () => log.push('show'),
      () => log.push('hide'),
    );
    gate.begin();
    gate.begin();
    expect(timers.pending()).toBe(1);
    timers.fire();
    gate.end();
    gate.begin();
    timers.fire();
    expect(log).toEqual(['show', 'hide', 'show']);
  });
});
