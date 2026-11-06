import { describe, expect, it } from 'vitest';
import { ARENA_DEPTH, ARENA_WIDTH } from '../../src/core/constants';
import { boxHitsCircle, direction, isqrt } from '../../src/core/geometry';

const RADIUS = 40;
/** A box from the origin along +x: 0 to 100 forward, 70 to each side. */
const BOX = { originX: 500, originZ: 450, dirX: 1000, dirZ: 0, near: 0, far: 100, halfDepth: 70 };

describe('isqrt', () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 2],
    [8, 2],
    [9, 3],
    [99, 9],
    [100, 10],
    [101, 10],
    [6399, 79],
    [6400, 80],
    [3370000, 1835],
    [3370000000000, 1835755],
    [94906265 * 94906265, 94906265],
    [Number.MAX_SAFE_INTEGER, 94906265],
  ])('isqrt(%d) is %d', (value, root) => {
    expect(isqrt(value)).toBe(root);
  });

  it('returns 0 for a negative input', () => {
    expect(isqrt(-5)).toBe(0);
  });
});

describe('direction', () => {
  it.each([
    [100, 0, 1000, 0],
    [-100, 0, -1000, 0],
    [0, 100, 0, 1000],
    [0, -100, 0, -1000],
    [1, 1, 707, 707],
    [-1, 1, -707, 707],
    [3, 4, 600, 800],
    [1600, 1, 1000, 0],
  ])('points along (%d, %d) as (%d, %d)', (dx, dz, dirX, dirZ) => {
    expect(direction(100, 100, 100 + dx, 100 + dz)).toEqual({ x: dirX, z: dirZ });
  });

  it('has no direction when the positions coincide', () => {
    expect(direction(5, 9, 5, 9)).toBeNull();
  });

  it('never exceeds unit length and stays within rounding of it, across the whole arena', () => {
    const step = 37;
    for (let dx = -ARENA_WIDTH; dx <= ARENA_WIDTH; dx += step) {
      for (let dz = -ARENA_DEPTH; dz <= ARENA_DEPTH; dz += step) {
        const dir = direction(0, 0, dx, dz);
        if (dir === null) continue;
        const lengthSquared = dir.x * dir.x + dir.z * dir.z;
        expect(lengthSquared).toBeLessThanOrEqual(1000 * 1000);
        expect(lengthSquared).toBeGreaterThanOrEqual(997 * 997);
      }
    }
  });

  it('negates exactly when reversed, with no negative zero', () => {
    const forward = direction(0, 0, 1, 1800);
    const backward = direction(1, 1800, 0, 0);
    expect(forward).toEqual({ x: 0, z: 1000 });
    expect(backward).toEqual({ x: 0, z: -1000 });
    expect(Object.is(backward?.x, 0)).toBe(true);
  });
});

describe('boxHitsCircle', () => {
  it.each([
    ['in the box', 550, 450, true],
    ['just short of the back edge', 461, 450, true],
    ['touching the back edge', 460, 450, false],
    ['just short of the front edge', 639, 450, true],
    ['touching the front edge', 640, 450, false],
    ['just inside the side', 550, 559, true],
    ['touching the side', 550, 560, false],
    ['just inside on the far side', 550, 341, true],
    ['touching the far side', 550, 340, false],
    ['inside a rounded corner', 625, 545, true],
    ['outside a rounded corner', 635, 550, false],
  ])('%s', (_label, x, z, expected) => {
    expect(boxHitsCircle(BOX, x, z, RADIUS)).toBe(expected);
  });

  it('turns with its direction', () => {
    const turned = { ...BOX, dirX: 0, dirZ: 1000 };
    expect(boxHitsCircle(turned, 500, 589, RADIUS)).toBe(true);
    expect(boxHitsCircle(turned, 500, 590, RADIUS)).toBe(false);
    expect(boxHitsCircle(turned, 609, 500, RADIUS)).toBe(true);
    expect(boxHitsCircle(turned, 610, 500, RADIUS)).toBe(false);
  });

  it('handles a diagonal box, and a negative near edge behind the origin', () => {
    const diagonal = { ...BOX, dirX: 707, dirZ: 707, near: -50 };
    expect(boxHitsCircle(diagonal, 570, 520, RADIUS)).toBe(true);
    expect(boxHitsCircle(diagonal, 450, 400, RADIUS)).toBe(true);
    expect(boxHitsCircle(diagonal, 400, 350, RADIUS)).toBe(false);
    expect(boxHitsCircle(diagonal, 650, 250, RADIUS)).toBe(false);
  });

  it('gives the same answer mirrored through the arena centre', () => {
    const mirroredBox = {
      ...BOX,
      originX: ARENA_WIDTH - BOX.originX,
      originZ: ARENA_DEPTH - BOX.originZ,
      dirX: -600,
      dirZ: -800,
    };
    const angled = { ...BOX, dirX: 600, dirZ: 800 };
    for (let x = 400; x < 700; x += 7) {
      for (let z = 300; z < 700; z += 7) {
        expect(boxHitsCircle(mirroredBox, ARENA_WIDTH - x, ARENA_DEPTH - z, RADIUS)).toBe(
          boxHitsCircle(angled, x, z, RADIUS),
        );
      }
    }
  });
});
