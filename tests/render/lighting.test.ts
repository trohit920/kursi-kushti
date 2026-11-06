import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ASSEMBLY_HALL } from '../../src/render/arenas/assemblyHall';
import { COUNTING_HALL } from '../../src/render/arenas/countingHall';
import { DEBATE_STUDIO } from '../../src/render/arenas/debateStudio';
import { MONSOON_STAGE } from '../../src/render/arenas/monsoonStage';
import { PACKED_RALLY } from '../../src/render/arenas/packedRally';
import { RALLY_GROUND } from '../../src/render/arenas/rallyGround';
import { ARENA_SHADOW_BOUNDS, fitShadowCamera, type ShadowBounds } from '../../src/render/lighting';

const ARENAS = {
  RALLY_GROUND,
  PACKED_RALLY,
  COUNTING_HALL,
  MONSOON_STAGE,
  ASSEMBLY_HALL,
  DEBATE_STUDIO,
};
const NAMES = Object.keys(ARENAS) as (keyof typeof ARENAS)[];
const SMALL_BOX: ShadowBounds = { min: [-2, 0, -1], max: [2, 3, 1] };
const EPSILON = 1e-6;

/** Every corner of a box, as a point. */
function corners({ min, max }: ShadowBounds): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (const x of [min[0], max[0]]) {
    for (const y of [min[1], max[1]]) {
      for (const z of [min[2], max[2]]) points.push(new THREE.Vector3(x, y, z));
    }
  }
  return points;
}

/** A light at a spot looking at the origin, as the fit assumes. */
function viewOf(position: readonly [number, number, number]): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera();
  camera.position.set(...position);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

describe('fitShadowCamera', () => {
  it.each([[[-5, 8, 9]], [[0, 10, 0.01]], [[9, 3, -2]]] as const)(
    'holds every corner of the box from a light at %j',
    (position) => {
      const fit = fitShadowCamera(position, SMALL_BOX);
      const view = viewOf(position);
      for (const corner of corners(SMALL_BOX)) {
        const local = corner.applyMatrix4(view.matrixWorldInverse);
        expect(local.x).toBeGreaterThanOrEqual(fit.left - EPSILON);
        expect(local.x).toBeLessThanOrEqual(fit.right + EPSILON);
        expect(local.y).toBeGreaterThanOrEqual(fit.bottom - EPSILON);
        expect(local.y).toBeLessThanOrEqual(fit.top + EPSILON);
        expect(-local.z).toBeGreaterThanOrEqual(fit.near - EPSILON);
        expect(-local.z).toBeLessThanOrEqual(fit.far + EPSILON);
      }
    },
  );

  it('is tight: no side sits further from the box than it has to', () => {
    const fit = fitShadowCamera([0, 10, 0.001], SMALL_BOX);
    expect(fit.right - fit.left).toBeLessThan(4 + 1);
    expect(fit.far - fit.near).toBeLessThan(3 + 1);
  });

  it('keeps the near plane in front of the light', () => {
    expect(fitShadowCamera([1, 1, 1], SMALL_BOX).near).toBeGreaterThan(0);
  });
});

describe('arena lighting', () => {
  it.each(NAMES)('%s fits a shadow camera smaller than the whole scene', (name) => {
    const { keyPosition } = ARENAS[name].lights;
    const fit = fitShadowCamera(keyPosition, ARENA_SHADOW_BOUNDS);
    expect(fit.right - fit.left).toBeLessThan(40);
    expect(fit.top - fit.bottom).toBeLessThan(40);
  });

  it.each(NAMES)('%s has a key, a fill and a rim from behind the fighters', (name) => {
    const { key, fill, rim, rimPosition } = ARENAS[name].lights;
    expect(key).toBeGreaterThan(0);
    expect(fill).toBeGreaterThan(0);
    expect(rim).toBeGreaterThan(0);
    expect(rimPosition[2]).toBeLessThan(0);
  });

  it.each(NAMES)('%s has a sane fog range', (name) => {
    const { fog } = ARENAS[name].lights;
    expect(fog.near).toBeGreaterThan(0);
    expect(fog.far).toBeGreaterThan(fog.near);
  });

  it('gives every arena a look of its own', () => {
    const looks = NAMES.map((name) => {
      const { keyColor, skyColor, rimColor } = ARENAS[name].lights;
      return `${keyColor}:${skyColor}:${rimColor}`;
    });
    expect(new Set(looks).size).toBe(NAMES.length);
  });
});
