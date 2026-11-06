import { describe, expect, it } from 'vitest';
import { FrameCache } from '../../src/input/frameCache';

/** A source that counts reads and returns a new number each time. */
function counter() {
  const state = { reads: 0 };
  return { state, read: () => ++state.reads };
}

describe('FrameCache', () => {
  it('reads once per frame and shares the value inside it', () => {
    const { state, read } = counter();
    let frame: number | null = 1;
    const cache = new FrameCache(read, () => frame);
    expect(cache.get()).toBe(1);
    expect(cache.get()).toBe(1);
    expect(state.reads).toBe(1);
    frame = 2;
    expect(cache.get()).toBe(2);
  });

  it('never caches when the frame time is unknown', () => {
    const { state, read } = counter();
    const cache = new FrameCache(read, () => null);
    cache.get();
    cache.get();
    expect(state.reads).toBe(2);
  });

  it('reads fresh after invalidate, even inside the same frame (a pad plugged in after the poll)', () => {
    const { read } = counter();
    const cache = new FrameCache(read, () => 7);
    expect(cache.get()).toBe(1);
    cache.invalidate();
    expect(cache.get()).toBe(2);
    expect(cache.get()).toBe(2);
  });
});
