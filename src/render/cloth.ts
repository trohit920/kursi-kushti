/**
 * A cheap flowing cloth for capes: one grid of vertices recomputed each frame around the
 * shoulders, streaming with a wave. The edge rows are painted a darker shade, as a sewn trim, and a
 * cape costs one draw call.
 */

import * as THREE from 'three';
import { setFinish } from './figureMaterial';
import type { BodySize } from './garments';
import type { RigMaterials } from './rigParts';

/** How much of the cloth's own colour the sewn trim keeps. */
const TRIM_SHADE = 0.55;
/** Weave tiles down and around the sheet. */
const WEAVE_TILES = 4;
const UV_ITEM_SIZE = 2;
const POSITION_ITEM_SIZE = 3;
const COLOR_ITEM_SIZE = 3;
/** Stations down and around the sheet, in 0..1; the two close together at each edge make the hem. */
const ROW_STATIONS: readonly number[] = [0, 0.16, 0.34, 0.52, 0.7, 0.86, 0.965, 0.97, 1];
const COLUMN_STATIONS: readonly number[] = [
  0, 0.02, 0.025, 0.12, 0.24, 0.37, 0.5, 0.63, 0.76, 0.88, 0.975, 0.98, 1,
];
const HEM_ROW_START = 7;
const HEM_LEFT_COLUMNS = 2;
const HEM_RIGHT_START = 11;
const WAVE_RADIANS_PER_ROW = 4.2;
const WAVE_RADIANS_PER_COLUMN = 2.6;
const WAVE_RADIANS_PER_TICK = 0.16;
const HALF = 0.5;

/** The shape of one cloth. */
export interface ClothShape {
  /** Radius around the neck, as a share of the torso width. */
  topRadiusShare: number;
  /** Radius at the hem, as a share of the torso width. */
  bottomRadiusShare: number;
  /** Length of the fall, as a share of the torso height. */
  lengthShare: number;
  /** How far round the body the cloth goes, in radians, centred on the back. */
  arc: number;
  /** Distance the hem streams out behind at full flow, in scene units. */
  flowReach: number;
  /** Rise of the hem at full flow, in scene units. */
  flowLift: number;
  /** Size of the ripple, in scene units. */
  rippleSize: number;
  /** Height of the neck on the torso, as a share of the torso height. */
  neckHeightShare: number;
}

/** A long, thin hero's cape that streams out behind. */
export const CAPE_SHAPE: ClothShape = {
  topRadiusShare: 0.52,
  bottomRadiusShare: 1.05,
  lengthShare: 2.25,
  arc: 2.7,
  flowReach: 1.05,
  flowLift: 0.46,
  rippleSize: 0.12,
  neckHeightShare: 0.98,
};

/** One animated cloth. */
export interface ClothSheet {
  mesh: THREE.Mesh;
  /** Moves the cloth: flow is 0 hanging to 1 streaming; the clock runs the ripple. */
  update(flow: number, clockTicks: number): void;
}

/** Indices of a grid of quads, as two triangles each. */
function gridIndices(rows: number, columns: number): number[] {
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const here = row * columns + column;
      const below = here + columns;
      indices.push(here, below, here + 1, here + 1, below, below + 1);
    }
  }
  return indices;
}

/** Weave coordinates of a sheet, from its stations. */
function gridUvs(): Float32Array {
  const uvs = new Float32Array(ROW_STATIONS.length * COLUMN_STATIONS.length * UV_ITEM_SIZE);
  ROW_STATIONS.forEach((down, row) => {
    COLUMN_STATIONS.forEach((around, column) => {
      const start = (row * COLUMN_STATIONS.length + column) * UV_ITEM_SIZE;
      uvs.set([around * WEAVE_TILES, down * WEAVE_TILES], start);
    });
  });
  return uvs;
}

/** Colours of a sheet: cloth, with hem rows and side columns a shade darker. */
function gridColors(hex: number): Float32Array {
  const rows = ROW_STATIONS.length;
  const columns = COLUMN_STATIONS.length;
  const colors = new Float32Array(rows * columns * COLOR_ITEM_SIZE);
  const cloth = new THREE.Color(hex);
  const hem = cloth.clone().multiplyScalar(TRIM_SHADE);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const isHem =
        row >= HEM_ROW_START || column <= HEM_LEFT_COLUMNS - 1 || column >= HEM_RIGHT_START;
      const color = isHem ? hem : cloth;
      colors.set([color.r, color.g, color.b], (row * columns + column) * COLOR_ITEM_SIZE);
    }
  }
  return colors;
}

/** Builds a cloth of a shape, cut to a body. */
export function createCape(
  shape: ClothShape,
  color: number,
  body: BodySize,
  materials: RigMaterials,
): ClothSheet {
  const rows = ROW_STATIONS.length;
  const columns = COLUMN_STATIONS.length;
  const positions = new THREE.BufferAttribute(
    new Float32Array(rows * columns * POSITION_ITEM_SIZE),
    POSITION_ITEM_SIZE,
  );
  positions.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', new THREE.BufferAttribute(gridColors(color), COLOR_ITEM_SIZE));
  geometry.setAttribute('uv', new THREE.BufferAttribute(gridUvs(), UV_ITEM_SIZE));
  setFinish(geometry, 'cloth');
  geometry.setIndex(gridIndices(rows, columns));
  const mesh = new THREE.Mesh(geometry, materials.cloth);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const top = body.torsoWidth * shape.topRadiusShare;
  const bottom = body.torsoWidth * shape.bottomRadiusShare;
  const length = body.torsoHeight * shape.lengthShare;
  const neckY = body.torsoHeight * shape.neckHeightShare;

  const update = (flow: number, clockTicks: number): void => {
    ROW_STATIONS.forEach((down, row) => {
      const radius = top + (bottom - top) * down;
      const bend = down * down;
      COLUMN_STATIONS.forEach((around, column) => {
        const angle = (around - HALF) * shape.arc;
        const ripple =
          Math.sin(
            clockTicks * WAVE_RADIANS_PER_TICK -
              down * WAVE_RADIANS_PER_ROW +
              around * WAVE_RADIANS_PER_COLUMN,
          ) *
          shape.rippleSize *
          down *
          (HALF + flow);
        const x = radius * Math.sin(angle) + ripple * HALF;
        const y = neckY - length * down + shape.flowLift * flow * bend;
        const z = -radius * Math.cos(angle) - shape.flowReach * flow * bend - ripple;
        positions.setXYZ(row * columns + column, x, y, z);
      });
    });
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  update(0, 0);
  return { mesh, update };
}
