import { describe, expect, it, vi } from 'vitest';
import {
  LOADING_DELAY_MS,
  LOADING_MIN_SHOW_MS,
  LoadingGate,
  type LoadingTimers,
} from '../../src/app/loadingGate';

/** Timers and a clock the test runs by hand. */
function fakeTimers(): LoadingTimers & { fire(): void; pending(): number; nowMs: number } {
  const waiting = new Map<number, () => void>();
  let next = 1;
  return {
    nowMs: 0,
    now() {
      return this.nowMs;
    },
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

/** A gate logging what it shows. */
function loggedGate(timers: LoadingTimers) {
  const log: string[] = [];
  const gate = new LoadingGate(
    timers,
    () => log.push('show'),
    () => log.push('hide'),
  );
  return { gate, log };
}

describe('LoadingGate', () => {
  it('waits about 150 ms before asking for the screen, and shows it for about 250 once up', () => {
    expect(LOADING_DELAY_MS).toBe(150);
    expect(LOADING_MIN_SHOW_MS).toBe(250);
  });

  it('shows nothing and waits for nothing when the match is ready in time', async () => {
    const timers = fakeTimers();
    const { gate, log } = loggedGate(timers);
    gate.begin();
    await gate.finish();
    expect(timers.pending()).toBe(0);
    timers.fire();
    expect(log).toEqual([]);
  });

  it('holds a screen that has only just appeared until the least time has passed', async () => {
    const timers = fakeTimers();
    const { gate, log } = loggedGate(timers);
    gate.begin();
    timers.fire();
    expect(log).toEqual(['show']);
    timers.nowMs = 25;
    let done = false;
    const finishing = gate.finish().then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    expect(log).toEqual(['show']);
    timers.fire();
    await finishing;
    expect(log).toEqual(['show', 'hide']);
  });

  it('takes a screen that has been up long enough down at once, and only once', async () => {
    const timers = fakeTimers();
    const { gate, log } = loggedGate(timers);
    gate.begin();
    timers.fire();
    timers.nowMs = LOADING_MIN_SHOW_MS;
    await gate.finish();
    await gate.finish();
    expect(log).toEqual(['show', 'hide']);
  });

  it('drops at once on a cancel, whatever the time', () => {
    const timers = fakeTimers();
    const { gate, log } = loggedGate(timers);
    gate.begin();
    timers.fire();
    gate.cancel();
    expect(log).toEqual(['show', 'hide']);
    expect(timers.pending()).toBe(0);
  });

  it('starts over for the next match', async () => {
    const timers = fakeTimers();
    const { gate, log } = loggedGate(timers);
    gate.begin();
    gate.begin();
    expect(timers.pending()).toBe(1);
    timers.fire();
    gate.cancel();
    gate.begin();
    timers.fire();
    expect(log).toEqual(['show', 'hide', 'show']);
  });
});

describe('the loading screen and Esc', () => {
  /** A page node that accepts any property or call, so the screen can be built without a browser. */
  function plainNode(): unknown {
    return new Proxy({}, { get: () => () => plainNode() });
  }

  it('tells the caller when Esc is pressed and ignores other keys', async () => {
    vi.stubGlobal('document', { createElement: () => plainNode() });
    const { loadingScreen } = await import('../../src/ui/screens/loading');
    let heard = 0;
    const screen = loadingScreen(() => {
      heard += 1;
    });
    screen.onKey?.({ code: 'KeyW' } as KeyboardEvent);
    expect(heard).toBe(0);
    screen.onKey?.({ code: 'Escape' } as KeyboardEvent);
    expect(heard).toBe(1);
    vi.unstubAllGlobals();
  });
});
