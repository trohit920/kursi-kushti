import { describe, expect, it } from 'vitest';
import { runPaced, WorkStoppedError } from '../../src/render/workSlices';

/** A pace the test releases by hand. */
function handPace(): { pace(): Promise<void>; release(): void; waits(): number } {
  let waiting: (() => void) | null = null;
  let waits = 0;
  return {
    pace: () =>
      new Promise((resolve) => {
        waits += 1;
        waiting = resolve;
      }),
    release: () => {
      const go = waiting;
      waiting = null;
      go?.();
    },
    waits: () => waits,
  };
}

/** Lets promise callbacks run. */
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

describe('runPaced', () => {
  it('runs nothing until the pace allows, then one step per wait', async () => {
    const hand = handPace();
    const ran: number[] = [];
    const done = runPaced([() => ran.push(1), () => ran.push(2)], hand.pace, () => false);
    await settle();
    expect(ran).toEqual([]);
    hand.release();
    await settle();
    expect(ran).toEqual([1]);
    hand.release();
    await done;
    expect(ran).toEqual([1, 2]);
    expect(hand.waits()).toBe(2);
  });

  it('waits out a step that returns a promise before the next wait', async () => {
    const hand = handPace();
    let finish: () => void = () => undefined;
    const done = runPaced(
      [
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      ],
      hand.pace,
      () => false,
    );
    hand.release();
    await settle();
    expect(hand.waits()).toBe(1);
    finish();
    await done;
  });

  it('stops between steps when asked', async () => {
    const hand = handPace();
    const ran: number[] = [];
    let stopped = false;
    const done = runPaced(
      [
        () => {
          ran.push(1);
          stopped = true;
        },
        () => ran.push(2),
      ],
      hand.pace,
      () => stopped,
    );
    hand.release();
    await settle();
    hand.release();
    await done;
    expect(ran).toEqual([1]);
  });

  it('ends quietly when a step is abandoned, and passes on any other error', async () => {
    const quiet = runPaced(
      [
        () => {
          throw new WorkStoppedError();
        },
      ],
      () => Promise.resolve(),
      () => false,
    );
    await expect(quiet).resolves.toBeUndefined();
    const loud = runPaced(
      [
        () => {
          throw new RangeError('real');
        },
      ],
      () => Promise.resolve(),
      () => false,
    );
    await expect(loud).rejects.toThrow(RangeError);
  });
});
