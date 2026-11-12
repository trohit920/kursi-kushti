import { describe, expect, it } from 'vitest';
import {
  axisRange,
  compact,
  cutGround,
  DEFAULT_NORMALISE,
  EmptyMeshError,
  feetCentre,
  fitGround,
  fitPlane,
  type MeshArrays,
  normaliseAvatar,
  optionsFor,
  placeOnFloor,
  rotate,
  turnAround,
  uprightTurn,
} from '../../tools/avatar-pipeline/normalise';

const TOLERANCE_DIGITS = 4;
const LEAN = 0.15;

/** A vertical strip of quads from y = 0 to 1 at x in [-0.1, 0.1], leaning by dz per unit height. */
function column(lean: number, rows = 20): MeshArrays {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const y = row / rows;
    for (const x of [-0.1, 0.1]) {
      positions.push(x, y, -lean * y);
      normals.push(0, 0, -1);
    }
    if (row > 0) {
      const base = (row - 1) * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: null,
    indices: Uint32Array.from(indices),
  };
}

/** A flat grid of quads at height y over [-0.3, 0.3] squared, facing up. */
function disc(y: number, slopeZ = 0, cells = 8): MeshArrays {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= cells; i += 1) {
    for (let j = 0; j <= cells; j += 1) {
      const x = -0.3 + (0.6 * i) / cells;
      const z = -0.3 + (0.6 * j) / cells;
      positions.push(x, y + slopeZ * z, z);
      normals.push(0, 1, 0);
      if (i < cells && j < cells) {
        const a = i * (cells + 1) + j;
        indices.push(a, a + 1, a + cells + 1, a + 1, a + cells + 2, a + cells + 1);
      }
    }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: null,
    indices: Uint32Array.from(indices),
  };
}

/** Joins two meshes into one. */
function join(first: MeshArrays, second: MeshArrays): MeshArrays {
  const offset = first.positions.length / 3;
  return {
    positions: Float32Array.from([...first.positions, ...second.positions]),
    normals: Float32Array.from([...(first.normals ?? []), ...(second.normals ?? [])]),
    uvs: null,
    indices: Uint32Array.from([...first.indices, ...[...second.indices].map((i) => i + offset)]),
  };
}

describe('turnAround', () => {
  it('turns a model facing -Z to face +Z, keeping its height', () => {
    const turned = turnAround(column(0));
    expect(turned.normals?.[2]).toBe(1);
    expect(axisRange(turned.positions, 1)).toEqual([0, 1]);
  });
});

describe('fitPlane', () => {
  it.each([
    [0, 0, 0.5],
    [0.2, -0.1, 0],
    [-0.3, 0.25, 1],
  ])('recovers the plane with slopes %f, %f and height %f', (slopeX, slopeZ, height) => {
    const points: [number, number, number][] = [];
    for (const x of [-1, 0, 1, 2]) {
      for (const z of [-1, 0.5, 2]) points.push([x, slopeX * x + slopeZ * z + height, z]);
    }
    const plane = fitPlane(points);
    expect(plane?.slopeX).toBeCloseTo(slopeX, TOLERANCE_DIGITS);
    expect(plane?.slopeZ).toBeCloseTo(slopeZ, TOLERANCE_DIGITS);
    expect(plane?.height).toBeCloseTo(height, TOLERANCE_DIGITS);
  });

  it('gives null for points on one line', () => {
    expect(
      fitPlane([
        [0, 0, 0],
        [1, 1, 1],
        [2, 2, 2],
      ]),
    ).toBeNull();
  });
});

describe('the ground disc', () => {
  it('is found under a body even when tilted', () => {
    const plane = fitGround(join(column(0), disc(0, 0.1)), DEFAULT_NORMALISE);
    expect(plane?.slopeZ).toBeCloseTo(0.1, 2);
  });

  it('is cut away while the body standing on it stays', () => {
    const body = column(0);
    const mesh = join(body, disc(0));
    const plane = fitGround(mesh, DEFAULT_NORMALISE);
    expect(plane).not.toBeNull();
    if (plane === null) return;
    const { mesh: cut, removed } = cutGround(mesh, plane, 0.02);
    expect(removed).toBe(disc(0).indices.length / 3);
    expect(cut.indices.length).toBe(body.indices.length);
  });

  it('is left alone when there is none', () => {
    expect(fitGround(column(0), DEFAULT_NORMALISE)).toBeNull();
  });
});

describe('compact', () => {
  it('drops unused vertices and renumbers the triangles', () => {
    const mesh = { ...column(0), indices: Uint32Array.from([4, 5, 6]) };
    const compacted = compact(mesh);
    expect([...compacted.indices]).toEqual([0, 1, 2]);
    expect(compacted.positions.length).toBe(9);
    expect(compacted.positions[1]).toBeCloseTo(mesh.positions[13] ?? 0);
  });
});

describe('standing upright', () => {
  it('finds the lean that brings the head over the legs', () => {
    const { aboutX, aboutZ } = uprightTurn(column(LEAN).positions, DEFAULT_NORMALISE);
    expect(aboutX).toBeCloseTo(Math.atan(LEAN), 3);
    expect(aboutZ).toBeCloseTo(0);
  });

  it('removes the lean when applied', () => {
    const leaning = column(LEAN);
    const { aboutX } = uprightTurn(leaning.positions, DEFAULT_NORMALISE);
    const upright = rotate(leaning, aboutX, 0);
    const [low, high] = axisRange(upright.positions, 2);
    expect(high - low).toBeLessThan(1e-5);
  });
});

describe('normaliseAvatar', () => {
  it('turns, cuts the disc, stands upright and puts the feet on the floor, centred', () => {
    const source = join(column(LEAN), disc(0));
    const { mesh, report } = normaliseAvatar(source);
    expect(report.groundTrianglesRemoved).toBe(disc(0).indices.length / 3);
    expect(axisRange(mesh.positions, 1)[0]).toBeCloseTo(0);
    const [xLow, xHigh] = axisRange(mesh.positions, 0);
    const [zLow, zHigh] = axisRange(mesh.positions, 2);
    expect(xLow + xHigh).toBeCloseTo(0);
    expect(zLow + zHigh).toBeCloseTo(0);
    expect(zHigh - zLow).toBeLessThan(1e-5);
    expect(mesh.normals?.[2]).toBeGreaterThan(0.9);
  });

  it('refuses an empty mesh', () => {
    const empty = { ...column(0), indices: new Uint32Array(0) };
    expect(() => normaliseAvatar(empty)).toThrow(EmptyMeshError);
  });

  it('keeps everything, flat low surfaces included, when the ground cut is off', () => {
    const source = join(column(0), disc(0));
    const triangles = source.indices.length / 3;
    const { mesh, report } = normaliseAvatar(source, { ...DEFAULT_NORMALISE, cutGround: false });
    expect(report.groundTrianglesRemoved).toBe(0);
    expect(mesh.indices.length / 3).toBe(triangles);
    expect(axisRange(mesh.positions, 1)[0]).toBeCloseTo(0);
  });
});

describe('placeOnFloor', () => {
  /** Three points: two feet at the bottom, and a head high up and far behind them. */
  const deepFigure: MeshArrays = {
    positions: Float32Array.from([0.3, 0, 0.2, 0.5, 0, 0.2, 0.4, 1, -1.5]),
    normals: null,
    uvs: null,
    indices: Uint32Array.from([0, 1, 2]),
  };

  it('centres the feet, not the bounds, so the floor ring sits under the feet', () => {
    expect(feetCentre(deepFigure.positions)).toEqual([expect.closeTo(0.4), expect.closeTo(0.2)]);
    const placed = placeOnFloor(deepFigure).positions;
    expect(placed[0]).toBeCloseTo(-0.1);
    expect(placed[3]).toBeCloseTo(0.1);
    expect(placed[2]).toBeCloseTo(0);
    expect(placed[7]).toBeCloseTo(1);
    expect(placed[8]).toBeCloseTo(-1.7);
  });

  it('puts the lowest point on the floor', () => {
    const lifted = { ...deepFigure, positions: Float32Array.from([0, 2, 0, 1, 2, 0, 0, 3, 0]) };
    expect(axisRange(placeOnFloor(lifted).positions, 1)[0]).toBeCloseTo(0);
  });
});

describe('optionsFor', () => {
  it('keeps the legs of Maya Behen, whose low flat hem is not a ground disc', () => {
    expect(optionsFor('maya').cutGround).toBe(false);
    expect(optionsFor('maya').groundBand).toBe(DEFAULT_NORMALISE.groundBand);
  });

  it.each(['mody', 'tez', 'toString', 'custom-1'])('uses the defaults for %s', (id) => {
    expect(optionsFor(id)).toEqual(DEFAULT_NORMALISE);
  });
});
