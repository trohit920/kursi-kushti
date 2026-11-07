import { describe, expect, it } from 'vitest';
import {
  RECHECK_DELAYS_MS,
  readViewport,
  type ViewportReading,
  ViewportTracker,
  viewportOrientation,
} from '../../src/render/viewportModel';

/** A reading of a window with a matching visual viewport. */
function reading(width: number, height: number, extra?: Partial<ViewportReading>): ViewportReading {
  return {
    innerWidth: width,
    innerHeight: height,
    visual: { width, height, scale: 1 },
    editing: false,
    ...extra,
  };
}

describe('readViewport', () => {
  it('prefers the visual viewport, which follows the toolbars', () => {
    const size = readViewport(reading(390, 844, { visual: { width: 390, height: 664, scale: 1 } }));
    expect(size).toEqual({ width: 390, height: 664 });
  });

  it('uses the window size where there is no visual viewport', () => {
    expect(readViewport(reading(844, 390, { visual: null }))).toEqual({ width: 844, height: 390 });
  });

  it('rounds the fractions a browser reports', () => {
    const visual = { width: 389.6, height: 663.5, scale: 1 };
    expect(readViewport(reading(390, 664, { visual }))).toEqual({ width: 390, height: 664 });
  });

  it('ignores the visual viewport while the page is pinch zoomed', () => {
    const visual = { width: 195, height: 332, scale: 2 };
    expect(readViewport(reading(390, 664, { visual }))).toEqual({ width: 390, height: 664 });
  });

  it('ignores the visual viewport while a keyboard takes the lower part', () => {
    const visual = { width: 390, height: 300, scale: 1 };
    const size = readViewport(reading(390, 664, { visual, editing: true }));
    expect(size).toEqual({ width: 390, height: 664 });
  });

  it('falls back to the window when the visual viewport reports nothing', () => {
    const visual = { width: 0, height: 0, scale: 1 };
    expect(readViewport(reading(390, 664, { visual }))).toEqual({ width: 390, height: 664 });
  });
});

describe('viewportOrientation', () => {
  it.each([
    [320, 568, 'portrait'],
    [568, 232, 'landscape'],
    [400, 400, 'landscape'],
  ] as const)('calls %i by %i %s', (width, height, expected) => {
    expect(viewportOrientation({ width, height })).toBe(expected);
  });
});

describe('ViewportTracker', () => {
  it('starts on the first reading and reports only real changes', () => {
    const tracker = new ViewportTracker(reading(390, 664));
    expect(tracker.current()).toEqual({ width: 390, height: 664 });
    expect(tracker.observe(reading(390, 664))).toBe(false);
    expect(tracker.observe(reading(664, 390))).toBe(true);
    expect(tracker.current()).toEqual({ width: 664, height: 390 });
  });

  it('settles on the true size when a rotation first reports the old one', () => {
    const tracker = new ViewportTracker(reading(390, 664));
    const seen = [reading(390, 664), reading(390, 664), reading(664, 390)];
    const changes = seen.map((next) => tracker.observe(next));
    expect(changes).toEqual([false, false, true]);
    expect(tracker.current()).toEqual({ width: 664, height: 390 });
  });

  it('follows a toolbar hiding in the same orientation', () => {
    const tracker = new ViewportTracker(reading(390, 664));
    expect(tracker.observe(reading(390, 750))).toBe(true);
    expect(tracker.current().height).toBe(750);
  });

  it('keeps the last good size through a report of nothing', () => {
    const tracker = new ViewportTracker(reading(390, 664));
    expect(tracker.observe(reading(0, 0, { visual: null }))).toBe(false);
    expect(tracker.current()).toEqual({ width: 390, height: 664 });
  });

  it('holds the height while typing, so the page does not jump under the keyboard', () => {
    const tracker = new ViewportTracker(reading(390, 664));
    expect(tracker.observe(reading(390, 300, { editing: true }))).toBe(false);
    expect(tracker.current().height).toBe(664);
  });

  it('still follows a rotation while typing', () => {
    const tracker = new ViewportTracker(reading(390, 664));
    expect(tracker.observe(reading(664, 200, { editing: true }))).toBe(true);
    expect(tracker.current()).toEqual({ width: 664, height: 200 });
  });
});

describe('the delayed re-checks', () => {
  it('rise, and last long enough for a late iOS report', () => {
    const sorted = [...RECHECK_DELAYS_MS].sort((a, b) => a - b);
    expect(RECHECK_DELAYS_MS).toEqual(sorted);
    expect(RECHECK_DELAYS_MS.at(-1)).toBeGreaterThanOrEqual(1000);
  });
});
