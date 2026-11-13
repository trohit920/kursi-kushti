import { describe, expect, it } from 'vitest';
import { type DwellClock, MODEL_DWELL_MS, ModelDwell } from '../../src/app/modelDwell';

/** A clock moved by hand, so the dwell is tested without real time. */
class HandClock implements DwellClock {
  now = 0;
  private next = 1;
  private readonly timers = new Map<number, { at: number; run: () => void }>();

  set(run: () => void, ms: number): number {
    const handle = this.next;
    this.next += 1;
    this.timers.set(handle, { at: this.now + ms, run });
    return handle;
  }

  clear(handle: number): void {
    this.timers.delete(handle);
  }

  advance(ms: number): void {
    this.now += ms;
    for (const [handle, timer] of [...this.timers]) {
      if (timer.at > this.now) continue;
      this.timers.delete(handle);
      timer.run();
    }
  }

  get waiting(): number {
    return this.timers.size;
  }
}

const MODELLED = new Set(['mody', 'kejri', 'rahool']);

/** A dwell on a hand clock that records what it asks for. */
function dwellOn(clock: HandClock): { dwell: ModelDwell; asked: string[] } {
  const asked: string[] = [];
  const dwell = new ModelDwell({
    hasModel: (id) => MODELLED.has(id),
    request: (id) => asked.push(id),
    clock,
  });
  return { dwell, asked };
}

describe('ModelDwell', () => {
  it('waits about 300 ms on a fighter before asking for its model', () => {
    expect(MODEL_DWELL_MS).toBe(300);
    const clock = new HandClock();
    const { dwell, asked } = dwellOn(clock);
    dwell.point('mody');
    clock.advance(MODEL_DWELL_MS - 1);
    expect(asked).toEqual([]);
    clock.advance(1);
    expect(asked).toEqual(['mody']);
  });

  it('asks for nothing while the cursor runs across the strip', () => {
    const clock = new HandClock();
    const { dwell, asked } = dwellOn(clock);
    for (const id of ['mody', 'kejri', 'rahool', 'mody', 'kejri']) {
      dwell.point(id);
      clock.advance(120);
    }
    expect(asked).toEqual([]);
    clock.advance(MODEL_DWELL_MS);
    expect(asked).toEqual(['kejri']);
  });

  it('asks once per fighter, however often the cursor comes back', () => {
    const clock = new HandClock();
    const { dwell, asked } = dwellOn(clock);
    for (const id of ['mody', 'kejri', 'mody', 'mody']) {
      dwell.point(id);
      clock.advance(MODEL_DWELL_MS);
    }
    expect(asked).toEqual(['mody', 'kejri']);
  });

  it.each([
    ['a built figure', 'ribbon'],
    ['a player-made fighter', 'custom-1'],
    ['an empty slot', null],
  ])('never asks for %s', (_name, id) => {
    const clock = new HandClock();
    const { dwell, asked } = dwellOn(clock);
    dwell.point(id);
    clock.advance(MODEL_DWELL_MS * 2);
    expect(asked).toEqual([]);
    expect(clock.waiting).toBe(0);
  });

  it('forgets a pending wait when the screen goes', () => {
    const clock = new HandClock();
    const { dwell, asked } = dwellOn(clock);
    dwell.point('mody');
    dwell.cancel();
    clock.advance(MODEL_DWELL_MS * 2);
    expect(asked).toEqual([]);
    expect(clock.waiting).toBe(0);
  });
});
