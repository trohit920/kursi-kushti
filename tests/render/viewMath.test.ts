import { describe, expect, it } from 'vitest';
import { ARENA_WIDTH } from '../../src/core/constants';
import {
  interpolatePosition,
  smoothingFactor,
  telegraphProgress,
  worldToSceneX,
  worldToSceneY,
} from '../../src/render/viewMath';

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
    const previous = { x: 100, y: 0, z: 0 };
    const current = { x: 106, y: 20, z: 0 };
    expect(interpolatePosition(previous, current, 0)).toEqual(previous);
    expect(interpolatePosition(previous, current, 1)).toEqual(current);
    expect(interpolatePosition(previous, current, 0.5)).toEqual({ x: 103, y: 10, z: 0 });
  });

  it('clamps alpha outside 0..1', () => {
    const previous = { x: 100, y: 0, z: 0 };
    const current = { x: 110, y: 0, z: 0 };
    expect(interpolatePosition(previous, current, 2)).toEqual(current);
    expect(interpolatePosition(previous, current, -1)).toEqual(previous);
  });

  it('snaps to the current position on a round-reset teleport', () => {
    const previous = { x: 1400, y: 0, z: 0 };
    const current = { x: 500, y: 0, z: 0 };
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
