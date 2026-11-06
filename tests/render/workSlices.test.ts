import { describe, expect, it } from 'vitest';
import { runInSlices, type SliceHost } from '../../src/render/workSlices';

const BUDGET_MS = 8;

/** A host whose clock only moves when a step says so, and whose idle turns the test releases. */
function fakeHost(): SliceHost & { turns: number; advance(ms: number): void; release(): void } {
  let clockMs = 0;
  let waiting: (() => void) | null = null;
  return {
    turns: 0,
    now: () => clockMs,
    nextTurn(callback) {
      this.turns += 1;
      waiting = callback;
    },
    advance(ms) {
      clockMs += ms;
    },
    release() {
      const callback = waiting;
      waiting = null;
      callback?.();
    },
  };
}

/** Lets promise callbacks run. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

describe('runInSlices', () => {
  it('does nothing until the first idle turn', async () => {
    const host = fakeHost();
    const ran: number[] = [];
    void runInSlices([() => ran.push(1)], host, BUDGET_MS);
    await settle();
    expect(ran).toEqual([]);
    host.release();
    await settle();
    expect(ran).toEqual([1]);
  });

  it('runs several cheap steps in one turn, and gives way once the budget is spent', async () => {
    const host = fakeHost();
    const ran: number[] = [];
    const step = (id: number, ms: number) => () => {
      ran.push(id);
      host.advance(ms);
    };
    const done = runInSlices([step(1, 2), step(2, 2), step(3, 5), step(4, 1)], host, BUDGET_MS);
    host.release();
    await settle();
    expect(ran).toEqual([1, 2, 3]);
    host.release();
    await done;
    expect(ran).toEqual([1, 2, 3, 4]);
  });

  it('waits out a step that returns a promise before going on', async () => {
    const host = fakeHost();
    const ran: string[] = [];
    let finish: () => void = () => undefined;
    const done = runInSlices(
      [
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
        () => ran.push('after'),
      ],
      host,
      BUDGET_MS,
    );
    host.release();
    await settle();
    expect(ran).toEqual([]);
    finish();
    await settle();
    host.release();
    await done;
    expect(ran).toEqual(['after']);
  });

  it('stops before the next step when asked', async () => {
    const host = fakeHost();
    const ran: number[] = [];
    let stopped = false;
    const done = runInSlices(
      [
        () => {
          ran.push(1);
          stopped = true;
        },
        () => ran.push(2),
      ],
      host,
      BUDGET_MS,
      () => stopped,
    );
    host.release();
    await done;
    expect(ran).toEqual([1]);
  });
});
