import { describe, expect, it } from 'vitest';
import { highestTierFor, type QualityTier } from '../../src/render/quality';
import { QualityGovernor } from '../../src/render/qualityGovernor';

const FAST_MS = 16.7;
const SLOW_MS = 40;
/** How much of each tier a device that can only just hold medium spends on a frame. */
const MARGINAL_DEVICE: Readonly<Record<QualityTier, number>> = { high: 30, medium: 17, low: 14 };

/** Feeds the same frame time a number of times and returns the tier changes it caused. */
function feed(governor: QualityGovernor, frameMs: number, frames: number): QualityTier[] {
  const changes: QualityTier[] = [];
  for (let i = 0; i < frames; i++) {
    const change = governor.observe(frameMs);
    if (change !== null) changes.push(change);
  }
  return changes;
}

const PHONE_HINTS = { deviceMemoryGb: null, cores: 4, coarsePointer: true, pixelRatio: 3 };

describe('QualityGovernor', () => {
  it('steps down within a second of sustained slow frames', () => {
    const governor = new QualityGovernor('high');
    expect(feed(governor, SLOW_MS, 30)).toEqual(['medium']);
    expect(governor.tier()).toBe('medium');
  });

  it('steps down within seconds on a device far too slow to fill the window soon', () => {
    const governor = new QualityGovernor('high');
    expect(feed(governor, 400, 7)).toEqual(['medium']);
  });

  it('takes one very long frame as no evidence at all', () => {
    const governor = new QualityGovernor('high');
    feed(governor, 16.7, 40);
    expect(feed(governor, 3000, 1)).toEqual([]);
    expect(feed(governor, 16.7, 40)).toEqual([]);
  });

  it('stays put through a tab throttled to one frame a second', () => {
    const governor = new QualityGovernor('high');
    expect(feed(governor, 1000, 120)).toEqual([]);
  });

  it('judges afresh after forgetting recent frames', () => {
    const governor = new QualityGovernor('high');
    feed(governor, SLOW_MS, 29);
    governor.forgetRecent();
    expect(feed(governor, SLOW_MS, 29)).toEqual([]);
  });

  it('keeps stepping down to low and stops there', () => {
    const governor = new QualityGovernor('high');
    expect(feed(governor, SLOW_MS, 300)).toEqual(['medium', 'low']);
  });

  it('steps up only after many seconds of sustained fast frames', () => {
    const governor = new QualityGovernor('low');
    expect(feed(governor, FAST_MS, 300)).toEqual([]);
    expect(feed(governor, FAST_MS, 500)).toEqual(['medium']);
    expect(feed(governor, FAST_MS, 800)).toEqual(['high']);
    expect(feed(governor, FAST_MS, 2000)).toEqual([]);
  });

  it('ignores a short burst of slow frames', () => {
    const governor = new QualityGovernor('high');
    feed(governor, FAST_MS, 100);
    expect(feed(governor, 200, 10)).toEqual([]);
    expect(feed(governor, FAST_MS, 100)).toEqual([]);
    expect(governor.tier()).toBe('high');
  });

  it('does not count a tier as fast while slow frames keep turning up', () => {
    const governor = new QualityGovernor('medium');
    const changes: QualityTier[] = [];
    for (let i = 0; i < 6000; i++) {
      const change = governor.observe(i % 4 === 0 ? SLOW_MS : FAST_MS);
      if (change !== null) changes.push(change);
    }
    expect(changes).toEqual([]);
  });

  it('never moves on a half fast, half slow trace', () => {
    const governor = new QualityGovernor('high');
    const changes: QualityTier[] = [];
    for (let i = 0; i < 20000; i++) {
      const change = governor.observe(i % 2 === 0 ? SLOW_MS : FAST_MS);
      if (change !== null) changes.push(change);
    }
    expect(changes).toEqual([]);
  });

  it('waits ever longer before retrying a tier the device could not hold', () => {
    const governor = new QualityGovernor('high');
    const upsAtMs: number[] = [];
    let clockMs = 0;
    while (clockMs < 600_000) {
      const frameMs = MARGINAL_DEVICE[governor.tier()];
      clockMs += frameMs;
      const change = governor.observe(frameMs);
      if (change === 'high') upsAtMs.push(clockMs);
    }
    expect(upsAtMs.length).toBeGreaterThanOrEqual(2);
    expect(upsAtMs.length).toBeLessThanOrEqual(6);
    const waits = upsAtMs.slice(1).map((at, index) => at - (upsAtMs[index] ?? 0));
    for (let i = 1; i < waits.length; i++) {
      expect(waits[i]).toBeGreaterThan((waits[i - 1] ?? 0) * 1.5);
    }
    expect(governor.tier()).toBe('medium');
  });

  it('takes no time from frames with nothing in them', () => {
    const governor = new QualityGovernor('high');
    expect(feed(governor, 0, 1000)).toEqual([]);
    expect(feed(governor, SLOW_MS, 29)).toEqual([]);
    expect(feed(governor, SLOW_MS, 1)).toEqual(['medium']);
  });
});

describe('the ceiling of a device', () => {
  /** Feeds comfortable frames for longer than any first step up waits. */
  function runComfortably(governor: QualityGovernor): void {
    for (let i = 0; i < 4000; i += 1) governor.observe(10);
  }

  it('lets a phone earn medium and no more', () => {
    const governor = new QualityGovernor('low', highestTierFor(PHONE_HINTS));
    runComfortably(governor);
    runComfortably(governor);
    runComfortably(governor);
    expect(governor.tier()).toBe('medium');
  });

  it('lets a desktop reach high', () => {
    const governor = new QualityGovernor(
      'low',
      highestTierFor({ ...PHONE_HINTS, coarsePointer: false }),
    );
    runComfortably(governor);
    runComfortably(governor);
    runComfortably(governor);
    expect(governor.tier()).toBe('high');
  });
});
