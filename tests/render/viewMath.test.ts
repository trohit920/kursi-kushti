import { describe, expect, it } from 'vitest';
import { ARENA_WIDTH } from '../../src/core/constants';
import {
  CAMERA_FOV_DEGREES,
  frameCamera,
  interpolatePosition,
  smoothingFactor,
  telegraphProgress,
  worldToSceneX,
  worldToSceneY,
} from '../../src/render/viewMath';

const WIDE = 16 / 9;
const ASPECTS: readonly number[] = [0.5, 4 / 3, WIDE, 2.4];
const FIGHTER_PAIRS: ReadonlyArray<[number, number]> = [
  [500, 1100],
  [40, 120],
  [1480, 1560],
  [40, 1560],
  [790, 870],
];

describe('world to scene', () => {
  it('centres the arena on x 0 at 100 world units per scene unit', () => {
    expect(worldToSceneX(ARENA_WIDTH / 2)).toBe(0);
    expect(worldToSceneX(0)).toBe(-8);
    expect(worldToSceneX(ARENA_WIDTH)).toBe(8);
    expect(worldToSceneY(100)).toBe(1);
  });
});

describe('interpolatePosition', () => {
  it('lerps between ticks by alpha', () => {
    const previous = { x: 100, y: 0 };
    const current = { x: 106, y: 20 };
    expect(interpolatePosition(previous, current, 0)).toEqual(previous);
    expect(interpolatePosition(previous, current, 1)).toEqual(current);
    expect(interpolatePosition(previous, current, 0.5)).toEqual({ x: 103, y: 10 });
  });

  it('clamps alpha outside 0..1', () => {
    const previous = { x: 100, y: 0 };
    const current = { x: 110, y: 0 };
    expect(interpolatePosition(previous, current, 2)).toEqual(current);
    expect(interpolatePosition(previous, current, -1)).toEqual(previous);
  });

  it('snaps to the current position on a round-reset teleport', () => {
    const previous = { x: 1400, y: 0 };
    const current = { x: 500, y: 0 };
    expect(interpolatePosition(previous, current, 0.25)).toEqual(current);
  });
});

describe('smoothingFactor', () => {
  it('is zero with no elapsed time and the rate after one tick', () => {
    expect(smoothingFactor(0.5, 0)).toBe(0);
    expect(smoothingFactor(0.5, 1)).toBeCloseTo(0.5);
  });

  it('is independent of how the elapsed time is split into frames', () => {
    const inOneFrame = smoothingFactor(0.3, 2);
    const single = smoothingFactor(0.3, 1);
    const inTwoFrames = single + (1 - single) * single;
    expect(inOneFrame).toBeCloseTo(inTwoFrames);
  });

  it('treats negative elapsed time, as after a rematch, as none', () => {
    expect(smoothingFactor(0.5, -10)).toBe(0);
  });
});

describe('frameCamera', () => {
  const halfTangent = Math.tan((CAMERA_FOV_DEGREES * Math.PI) / 360);

  it.each(ASPECTS)('keeps both fighters on screen at aspect %f', (aspect) => {
    for (const [first, second] of FIGHTER_PAIRS) {
      const frame = frameCamera(first, second, aspect);
      const halfWidth = frame.distance * halfTangent * aspect;
      for (const worldX of [first, second]) {
        expect(Math.abs(worldToSceneX(worldX) - frame.centerX)).toBeLessThan(halfWidth);
      }
    }
  });

  it('pulls back as the fighters separate', () => {
    const close = frameCamera(700, 900, WIDE);
    const far = frameCamera(40, 1560, WIDE);
    expect(far.distance).toBeGreaterThan(close.distance);
  });

  it('keeps a minimum distance when the fighters are close', () => {
    expect(frameCamera(790, 870, WIDE).distance).toBe(frameCamera(700, 960, WIDE).distance);
  });

  it('does not depend on fighter order', () => {
    expect(frameCamera(300, 900, WIDE)).toEqual(frameCamera(900, 300, WIDE));
  });

  it('stops following at the arena edge rather than centring on the wall', () => {
    const frame = frameCamera(40, 120, WIDE);
    expect(frame.centerX).toBeGreaterThan(worldToSceneX(80));
  });

  it('looks above the ground so the floor sits low in the frame', () => {
    expect(frameCamera(500, 1100, WIDE).lookY).toBeGreaterThan(0);
  });
});

describe('telegraphProgress', () => {
  it.each([
    [70, 100, 30, 0],
    [85, 100, 30, 0.5],
    [100, 100, 30, 1],
    [120, 100, 30, 1],
    [50, 100, 30, 0],
    [10, 10, 0, 1],
  ])('tick %f with active %f and startup %f gives %f', (tick, activeTick, startup, progress) => {
    expect(telegraphProgress(tick, activeTick, startup)).toBeCloseTo(progress);
  });
});
