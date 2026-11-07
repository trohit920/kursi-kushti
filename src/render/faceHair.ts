/**
 * Hair and beard of a sculpted head as their own lit surfaces. Each mesh starts exactly on its edge, the
 * hairline or the beard line, so the edge stays crisp at any size, however coarse the skin below it. The
 * hair's grid runs front to back around the side axis, so its combed strands never bunch at the crown.
 */

import type * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import {
  emptyArrays,
  type MeshArrays,
  type Point3,
  pushVertex,
  shadeColor,
  toGeometry,
  toVertexColor,
  type VertexColor,
} from './faceDrawing';
import { curveAt, type FaceSurface, smoothStep } from './faceSurface';

const HUNDREDTH = 0.01;
const SEARCH_STEPS = 14;

const HAIR_COLUMNS = 42;
const HAIR_ROWS = 13;
/** The sweep of the hair's grid: its columns run between these angles off straight up. */
const SWEEP_FRONT = 2.6;
const SWEEP_BACK = -2.8;
/** How close a column may run to the head's side poles, as a share of a quarter turn. */
const COLUMN_REACH = 0.97;
const HAIR_RAMP = 0.1;
/** Hair thins away over this share of the columns nearest each side. */
const HAIR_SIDE_RAMP = 0.16;
/** Times the strand pattern repeats across a whole hair or beard mesh. */
const STRAND_TILES = 7;
const HAIR_EDGE_SHADE = 0.86;
const LOCK_SHADE = 0.68;
const LOCK_ROOT_SHADE = 0.9;

const BEARD_COLUMNS = 40;
const BEARD_ROWS = 9;
const BEARD_BOTTOM_PITCH = -1.5;
const BEARD_TOP_PITCH = 0.5;
const BEARD_RAMP = 0.16;
const BEARD_END_RAMP = 0.2;
const BEARD_SCALLOP = 0.007;
const BEARD_SCALLOP_RATE = 17;
const BEARD_SHADE = 0.72;
const BEARD_STRAND_RATE = 40;
const BEARD_WAVE = 0.8;
const BEARD_ROOT_SHADE = 0.84;

/** Unit direction of a hair grid point: the column leans toward a side, the sweep goes over the top. */
function hairDirection(column: number, sweep: number): Point3 {
  const lean = (Math.PI / 2) * COLUMN_REACH * column;
  const ring = Math.cos(lean);
  return [Math.sin(lean), ring * Math.cos(sweep), ring * Math.sin(sweep)];
}

/** Searches along a column between a place with hair and a place without for the hairline. */
function hairlineSweep(
  surface: FaceSurface,
  column: number,
  inside: number,
  outside: number,
): number {
  let hit = inside;
  let miss = outside;
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const middle = (hit + miss) / 2;
    const [x, y, z] = hairDirection(column, middle);
    if (surface.hairShare(x, y, z) > 0.5) hit = middle;
    else miss = middle;
  }
  return hit;
}

/** Colour of a lock of hair at a column: bands of light and shade that run with the comb. */
function lockTone(base: VertexColor, column: number, row: number, locks: number): VertexColor {
  const band = 0.5 + 0.5 * Math.sin(column * locks * Math.PI);
  const strand = LOCK_SHADE + (1 - LOCK_SHADE) * band;
  const root = LOCK_ROOT_SHADE + (1 - LOCK_ROOT_SHADE) * row;
  const edge = HAIR_EDGE_SHADE + (1 - HAIR_EDGE_SHADE) * smoothStep(0, HAIR_RAMP, row);
  return shadeColor(base, strand * root * edge);
}

/** Appends the triangles of a grid laid out by column then row. */
function pushGrid(
  mesh: MeshArrays,
  base: number,
  columns: number,
  rows: number,
  flip: boolean,
): void {
  const stride = rows + 1;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const a = base + c * stride + r;
      const b = a + stride;
      if (flip) mesh.indices.push(a, a + 1, b, b, a + 1, b + 1);
      else mesh.indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
}

/** Adds the hair: columns from the front hairline, over the crown, to the nape. */
export function buildHair(
  surface: FaceSurface,
  face: FaceSculpt,
  hairColor: number,
): THREE.BufferGeometry {
  const mesh = emptyArrays();
  const base = toVertexColor(hairColor);
  const locks = face.hair.locks;
  for (let c = 0; c <= HAIR_COLUMNS; c++) {
    const column = (c / HAIR_COLUMNS) * 2 - 1;
    const front = hairlineSweep(surface, column, 0, SWEEP_FRONT);
    const back = hairlineSweep(surface, column, 0, SWEEP_BACK);
    for (let r = 0; r <= HAIR_ROWS; r++) {
      const share = r / HAIR_ROWS;
      const [dx, dy, dz] = hairDirection(column, front + (back - front) * share);
      const skin = surface.skinRadius(dx, dy, dz);
      const edgeRamp = Math.min(share, 1 - share);
      const ramp =
        smoothStep(0, HAIR_RAMP, edgeRamp) * smoothStep(0, HAIR_SIDE_RAMP, 1 - Math.abs(column));
      const out = skin + surface.hairLift(dx, dy, dz) * ramp;
      const p: Point3 = [dx * out, dy * out, dz * out];
      const tone = lockTone(base, c / HAIR_COLUMNS, edgeRamp * 2, locks);
      pushVertex(mesh, p, [dx, dy, dz], tone, 'hair', [(c / HAIR_COLUMNS) * STRAND_TILES, share]);
    }
  }
  pushGrid(mesh, 0, HAIR_COLUMNS, HAIR_ROWS, false);
  return toGeometry(mesh, true);
}

/** Searches up a yaw for the pitch at which the skin meets the top edge of the beard. */
function beardEdgePitch(surface: FaceSurface, face: FaceSculpt, yaw: number): number {
  const { beard } = face;
  if (beard === null) return BEARD_BOTTOM_PITCH;
  let low = BEARD_BOTTOM_PITCH;
  let high = BEARD_TOP_PITCH;
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const middle = (low + high) / 2;
    const dx = Math.sin(yaw) * Math.cos(middle);
    const dy = Math.sin(middle);
    const dz = Math.cos(yaw) * Math.cos(middle);
    const radius = surface.skinRadius(dx, dy, dz);
    if (dy * radius < curveAt(beard.edge, Math.abs(dx * radius))) low = middle;
    else high = middle;
  }
  return low;
}

/** Colour of a beard at a column and row: wavy strands, paler toward its ends. */
function beardTone(base: VertexColor, column: number, row: number): VertexColor {
  const wave = BEARD_WAVE * Math.sin(row * Math.PI * 2);
  const band = 0.5 + 0.5 * Math.sin(column * BEARD_STRAND_RATE + wave);
  const root = BEARD_ROOT_SHADE + (1 - BEARD_ROOT_SHADE) * smoothStep(0, 0.3, row);
  return shadeColor(base, (BEARD_SHADE + (1 - BEARD_SHADE) * band) * root);
}

/** Adds a beard: columns round the jaw, from the beard line down under the chin. */
export function buildBeard(
  surface: FaceSurface,
  face: FaceSculpt,
  hairColor: number,
): THREE.BufferGeometry | null {
  const { beard } = face;
  if (beard === null) return null;
  const mesh = emptyArrays();
  const base = toVertexColor(hairColor);
  const limit = beard.backYaw * HUNDREDTH;
  for (let c = 0; c <= BEARD_COLUMNS; c++) {
    const column = c / BEARD_COLUMNS;
    const across = column * 2 - 1;
    const yaw = across * limit;
    const scallop = BEARD_SCALLOP * Math.abs(Math.sin(across * BEARD_SCALLOP_RATE));
    const edge = beardEdgePitch(surface, face, yaw) + scallop;
    const endRamp = smoothStep(0, BEARD_END_RAMP, 1 - Math.abs(across));
    for (let r = 0; r <= BEARD_ROWS; r++) {
      const share = r / BEARD_ROWS;
      const pitch = edge + (BEARD_BOTTOM_PITCH - edge) * share;
      const dx = Math.sin(yaw) * Math.cos(pitch);
      const dy = Math.sin(pitch);
      const dz = Math.cos(yaw) * Math.cos(pitch);
      const skin = surface.skinRadius(dx, dy, dz);
      const x = dx * skin;
      const y = dy * skin;
      const lift = surface.beardLift(x, y) * smoothStep(0, BEARD_RAMP, share) * endRamp;
      const out = skin + lift;
      const p: Point3 = [dx * out, dy * out, dz * out];
      pushVertex(mesh, p, [dx, dy, dz], beardTone(base, column, share), 'hair', [
        column * STRAND_TILES,
        share,
      ]);
    }
  }
  pushGrid(mesh, 0, BEARD_COLUMNS, BEARD_ROWS, true);
  return toGeometry(mesh, true);
}
