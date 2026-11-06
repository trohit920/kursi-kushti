import { describe, expect, it } from 'vitest';
import { generateMaps, heightsToNormals, MAP_KINDS } from '../../src/render/proceduralMaps';
import { tileNoise } from '../../src/render/proceduralNoise';

const CHANNELS = 4;
const MID_GREY = 128;
const TOLERANCE = 1;
const SIZE = 32;

describe('heightsToNormals', () => {
  it('leaves a flat field pointing straight out', () => {
    const normals = heightsToNormals(new Float32Array(SIZE * SIZE).fill(0.5), SIZE, 1);
    expect(Math.abs((normals[0] ?? 0) - MID_GREY)).toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs((normals[1] ?? 0) - MID_GREY)).toBeLessThanOrEqual(TOLERANCE);
    expect(normals[2]).toBe(255);
    expect(normals[3]).toBe(255);
  });

  it('tilts away from a rise along x, and wraps round the tile edge', () => {
    const heights = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) heights[y * SIZE + SIZE / 2] = 1;
    const normals = heightsToNormals(heights, SIZE, 1);
    const left = (SIZE / 2 - 1) * CHANNELS;
    const right = (SIZE / 2 + 1) * CHANNELS;
    expect(normals[left] ?? 0).toBeLessThan(MID_GREY);
    expect(normals[right] ?? 0).toBeGreaterThan(MID_GREY);
    const edge = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) edge[y * SIZE] = 1;
    expect(heightsToNormals(edge, SIZE, 1)[(SIZE - 1) * CHANNELS] ?? 0).toBeLessThan(MID_GREY);
  });
});

describe('tileNoise', () => {
  it('stays in 0..1 and is the same every time for a seed', () => {
    const first = tileNoise(SIZE, 4, 7);
    expect(Array.from(first)).toEqual(Array.from(tileNoise(SIZE, 4, 7)));
    expect(Math.min(...first)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...first)).toBeLessThanOrEqual(1);
    expect(Array.from(first)).not.toEqual(Array.from(tileNoise(SIZE, 4, 8)));
  });

  it('tiles: the two sides of a seam differ no more than neighbours do', () => {
    const noise = tileNoise(SIZE, 4, 3);
    const stepAt = (a: number, b: number): number => Math.abs((noise[a] ?? 0) - (noise[b] ?? 0));
    let inner = 0;
    let seam = 0;
    for (let y = 0; y < SIZE; y++) {
      inner = Math.max(inner, stepAt(y * SIZE + 1, y * SIZE + 2));
      seam = Math.max(seam, stepAt(y * SIZE + SIZE - 1, y * SIZE));
    }
    expect(seam).toBeLessThanOrEqual(inner * 1.5);
  });
});

describe('generateMaps', () => {
  it.each(MAP_KINDS)(
    '%s gives full, opaque maps of the asked size, the same every time',
    (kind) => {
      const maps = generateMaps(kind, SIZE);
      const length = SIZE * SIZE * CHANNELS;
      expect(maps.albedo.length).toBe(length);
      expect(maps.normal.length).toBe(length);
      expect(maps.surface.length).toBe(length);
      expect(maps.albedo[3]).toBe(255);
      expect(Array.from(maps.albedo)).toEqual(Array.from(generateMaps(kind, SIZE).albedo));
    },
  );

  it('makes a wet floor far shinier somewhere than a carpet is anywhere', () => {
    const greens = (bytes: Uint8Array): number[] =>
      Array.from(bytes).filter((_, index) => index % CHANNELS === 1);
    expect(Math.min(...greens(generateMaps('wet', SIZE).surface))).toBeLessThan(
      Math.min(...greens(generateMaps('carpet', SIZE).surface)) / 2,
    );
  });
});
