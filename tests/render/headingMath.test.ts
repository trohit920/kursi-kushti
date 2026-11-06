import { describe, expect, it } from 'vitest';
import { FIGHTER_HALF_WIDTH } from '../../src/core/constants';
import {
  bodyYaw,
  FEET_RING_COLORS,
  FEET_RING_RADIUS,
  headingOf,
  interpolatePosition,
  lerpAngle,
  worldToSceneZ,
} from '../../src/render/viewMath';

describe('feet rings', () => {
  it('have the true radius of the core hurtbox, at scene scale', () => {
    expect(FEET_RING_RADIUS * 100).toBeCloseTo(FIGHTER_HALF_WIDTH);
  });

  it('tell the players apart with a colour each', () => {
    expect(FEET_RING_COLORS[0]).not.toBe(FEET_RING_COLORS[1]);
  });
});

describe('worldToSceneZ', () => {
  it('centres the depth on 0 at 100 world units per scene unit, with low z far away', () => {
    expect(worldToSceneZ(450)).toBe(0);
    expect(worldToSceneZ(0)).toBe(-4.5);
    expect(worldToSceneZ(900)).toBe(4.5);
  });
});

describe('interpolatePosition with depth', () => {
  it('lerps z by alpha', () => {
    const before = { x: 100, y: 0, z: 400 };
    const after = { x: 100, y: 0, z: 406 };
    expect(interpolatePosition(before, after, 0.5).z).toBe(403);
  });

  it('snaps on a teleport that is only in depth', () => {
    const before = { x: 100, y: 0, z: 0 };
    const after = { x: 100, y: 0, z: 800 };
    expect(interpolatePosition(before, after, 0.25).z).toBe(800);
  });
});

describe('headingOf', () => {
  it.each([
    [1000, 0, Math.PI / 2],
    [-1000, 0, -Math.PI / 2],
    [0, 1000, 0],
    [707, 707, Math.PI / 4],
  ])('turns a facing of %i, %i to its yaw', (facingX, facingZ, yaw) => {
    expect(headingOf(facingX, facingZ)).toBeCloseTo(yaw);
  });

  it('does not flip when x is nearly equal at a large z gap', () => {
    const towardCamera = headingOf(1, 999);
    const crossed = headingOf(-1, 999);
    expect(Math.abs(towardCamera - crossed)).toBeLessThan(0.01);
    const away = lerpAngle(headingOf(1, -999), headingOf(-1, -999), 0.5);
    expect(Math.abs(Math.abs(away) - Math.PI)).toBeLessThan(0.01);
  });
});

describe('lerpAngle', () => {
  it('takes the short way across the half turn', () => {
    const from = Math.PI - 0.1;
    const to = -Math.PI + 0.1;
    const middle = lerpAngle(from, to, 0.5);
    expect(Math.abs(Math.abs(middle) - Math.PI)).toBeLessThan(1e-9);
    expect(Math.abs(lerpAngle(from, to, 0.25) - (Math.PI - 0.05))).toBeLessThan(1e-9);
  });

  it('is exact at its ends', () => {
    expect(lerpAngle(0.2, 0.8, 0)).toBeCloseTo(0.2);
    expect(lerpAngle(0.2, 0.8, 1)).toBeCloseTo(0.8);
  });
});

describe('bodyYaw', () => {
  it('keeps a fighter facing the camera and one facing away exactly on line', () => {
    expect(bodyYaw(0, 0)).toBeCloseTo(0);
    expect(Math.abs(bodyYaw(Math.PI, 0))).toBeCloseTo(Math.PI);
  });

  it('shows a side-on fighter a little toward the camera, by mirror', () => {
    const right = bodyYaw(Math.PI / 2, 0);
    expect(right).toBeLessThan(Math.PI / 2);
    expect(right).toBeGreaterThan(Math.PI / 4);
    expect(bodyYaw(-Math.PI / 2, 0)).toBeCloseTo(-right);
  });

  it('turns the body toward the swing on either side', () => {
    expect(bodyYaw(Math.PI / 2, 0.3)).toBeGreaterThan(bodyYaw(Math.PI / 2, 0));
    expect(bodyYaw(-Math.PI / 2, 0.3)).toBeLessThan(bodyYaw(-Math.PI / 2, 0));
  });

  it('is continuous as a heading sweeps the whole turn', () => {
    let last = bodyYaw(-Math.PI, 0.3);
    for (let step = 1; step <= 720; step++) {
      const next = bodyYaw(-Math.PI + (step * Math.PI) / 360, 0.3);
      expect(Math.abs(next - last)).toBeLessThan(0.02);
      last = next;
    }
  });
});
