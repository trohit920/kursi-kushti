import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARENA_DEPTH, ARENA_WIDTH } from '../../src/core/constants';
import { boxHitsCircle, DIRECTION_SCALE, direction } from '../../src/core/geometry';
import type { Telegraph } from '../../src/core/types';
import { createZoneBand, layoutZoneBand } from '../../src/render/telegraphView';
import { WORLD_UNITS_PER_SCENE_UNIT } from '../../src/render/viewMath';

/** A telegraph from a point aimed at another, with a real core direction. */
function telegraphToward(
  from: readonly [number, number],
  to: readonly [number, number],
  near: number,
  far: number,
  halfDepth: number,
): Telegraph {
  const aim = direction(from[0], from[1], to[0], to[1]);
  if (aim === null) throw new RangeError('points coincide');
  return {
    owner: 0,
    moveId: 'unused',
    originX: from[0],
    originZ: from[1],
    dirX: aim.x,
    dirZ: aim.z,
    near,
    far,
    halfDepth,
    x0: 0,
    x1: ARENA_WIDTH,
    activeTick: 30,
    endTick: 50,
  };
}

const CASES: ReadonlyArray<readonly [string, Telegraph]> = [
  ['along +x', telegraphToward([300, 450], [900, 450], 0, 400, 75)],
  ['along -x', telegraphToward([900, 450], [300, 450], 50, 450, 75)],
  ['straight back', telegraphToward([800, 800], [800, 100], 0, 300, 140)],
  ['straight forward', telegraphToward([800, 100], [800, 800], 0, 300, 140)],
  ['on a shallow angle', telegraphToward([200, 300], [1200, 620], -30, 500, 140)],
  ['on a steep diagonal', telegraphToward([1300, 820], [977, 111], 10, 610, 75)],
];

/** World x and z of each vertex a mesh of a laid-out band really draws. */
function drawnPoints(mesh: THREE.Mesh): Array<readonly [number, number]> {
  mesh.updateWorldMatrix(true, false);
  const position = mesh.geometry.getAttribute('position');
  const point = new THREE.Vector3();
  const points: Array<readonly [number, number]> = [];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    points.push([
      point.x * WORLD_UNITS_PER_SCENE_UNIT + ARENA_WIDTH / 2,
      point.z * WORLD_UNITS_PER_SCENE_UNIT + ARENA_DEPTH / 2,
    ]);
  }
  return points;
}

/** Distances of a world point along and across a telegraph, as the core's hit test measures them. */
function measure(telegraph: Telegraph, x: number, z: number): { along: number; across: number } {
  const offsetX = x - telegraph.originX;
  const offsetZ = z - telegraph.originZ;
  return {
    along: (offsetX * telegraph.dirX + offsetZ * telegraph.dirZ) / DIRECTION_SCALE,
    across: (offsetX * telegraph.dirZ - offsetZ * telegraph.dirX) / DIRECTION_SCALE,
  };
}

describe('zone drawing against core geometry', () => {
  it.each(CASES)('puts the four corners on the core box, %s', (_name, telegraph) => {
    const band = createZoneBand(null, []);
    layoutZoneBand(band, telegraph, 1);
    const corners = drawnPoints(band.base);
    expect(corners).toHaveLength(4);
    const seen = new Set<string>();
    for (const [x, z] of corners) {
      const { along, across } = measure(telegraph, x, z);
      const fromNear = Math.abs(along - telegraph.near);
      const fromFar = Math.abs(along - telegraph.far);
      expect(Math.min(fromNear, fromFar)).toBeLessThan(0.01);
      expect(Math.abs(Math.abs(across) - telegraph.halfDepth)).toBeLessThan(0.01);
      seen.add(`${fromNear < fromFar ? 'near' : 'far'}:${across > 0 ? 1 : -1}`);
    }
    expect(seen.size).toBe(4);
  });

  it.each(CASES)('agrees with the core hit test around each corner, %s', (_name, telegraph) => {
    const band = createZoneBand(null, []);
    layoutZoneBand(band, telegraph, 1);
    const corners = drawnPoints(band.base);
    const centerX = corners.reduce((sum, [x]) => sum + x, 0) / corners.length;
    const centerZ = corners.reduce((sum, [, z]) => sum + z, 0) / corners.length;
    for (const [x, z] of corners) {
      const reach = Math.hypot(x - centerX, z - centerZ);
      const unitX = (x - centerX) / reach;
      const unitZ = (z - centerZ) / reach;
      expect(boxHitsCircle(telegraph, x - unitX * 4, z - unitZ * 4, 1)).toBe(true);
      expect(boxHitsCircle(telegraph, x + unitX * 4, z + unitZ * 4, 1)).toBe(false);
    }
  });

  it('grows the fill from the near edge toward the far edge', () => {
    const telegraph = telegraphToward([200, 300], [1200, 620], 0, 500, 140);
    const band = createZoneBand(null, []);
    layoutZoneBand(band, telegraph, 0.25);
    const alongs = drawnPoints(band.fill).map(([x, z]) => measure(telegraph, x, z).along);
    expect(Math.min(...alongs)).toBeCloseTo(0, 1);
    expect(Math.max(...alongs)).toBeCloseTo(125, 0);
  });

  it('keeps the rim on the same box, standing off the floor', () => {
    const telegraph = CASES[4]?.[1];
    if (telegraph === undefined) throw new RangeError('no case');
    const band = createZoneBand(null, []);
    layoutZoneBand(band, telegraph, 1);
    for (const [x, z] of drawnPoints(band.rim)) {
      const { along, across } = measure(telegraph, x, z);
      expect(along).toBeGreaterThanOrEqual(telegraph.near - 0.01);
      expect(along).toBeLessThanOrEqual(telegraph.far + 0.01);
      expect(Math.abs(across)).toBeLessThanOrEqual(telegraph.halfDepth + 0.01);
    }
  });
});
