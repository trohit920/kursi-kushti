/**
 * The skin and hair of a sculpted head as meshes: one shell over every direction from the head's
 * centre, with the sampling packed toward the face and colour and finish carried per vertex, built in
 * short steps, and a pair of ears. These are the head's lit surfaces; the marks live elsewhere.
 */

import type * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import type { FighterPalette } from '../core/types';
import {
  emptyArrays,
  type MeshArrays,
  mixColor,
  type Point3,
  pushVertex,
  shadeColor,
  toGeometry,
  toVertexColor,
  type VertexColor,
} from './faceDrawing';
import { type FaceSurface, smoothStep } from './faceSurface';

const HUNDREDTH = 0.01;
const ITEM_3 = 3;
/** Columns around and rows up the shell; a shell has twice their product in triangles. */
const SHELL_COLUMNS = 58;
const SHELL_ROWS = 42;
/** Share of a straight line in each warp: lower packs more of the grid into the face. */
const YAW_LINEAR = 0.3;
const PITCH_LINEAR = 0.36;
/** Hair at least this thick hides the skin under it. */
const HIDDEN_LIFT = 0.03;

/** Skin darkens toward these: the socket's shade, under the nose, and under the jaw. */
const SOCKET_SHADE = 0.82;
const SOCKET_SPREAD_X = 0.17;
const SOCKET_SPREAD_Y = 0.11;
const JAW_SHADE = 0.72;
const JAW_SHADE_TOP = -0.85;
const JAW_SHADE_BOTTOM = -1.2;
const NOSE_SHADOW = 0.7;
const NOSE_SHADOW_WIDTH = 0.2;
const NOSE_SHADOW_HEIGHT = 0.06;
const FOLD_SHADE = 0.82;
const FOLD_SPREAD = 0.045;
/** How far past the corner of the mouth the fold ends, in hundredths of a head radius. */
const FOLD_PAST_MOUTH = 4;
const TEMPLE_SHADE = 0.84;
const TEMPLE_FROM = 0.45;
const TEMPLE_TO = 0.75;
/** Height above the head's centre at which the temples are fully in shade, in head radii. */
const TEMPLE_UP = 0.3;
const BLUSH_COLOR = 0xc25a48;
const BLUSH_SHARE = 0.22;
const BLUSH_SPREAD = 0.2;
const NOSE_TIP_BLUSH = 0.1;
const NOSE_TIP_SPREAD = 0.16;

const EAR_COLUMNS = 10;
const EAR_ROWS = 7;
const EAR_THICK = 0.22;
const EAR_DEPTH_SHARE = 0.56;
/** Below 1, squares off the egg of an ear so its top is round and never a point. */
const EAR_ROUNDNESS = 0.7;
const EAR_TOP_WIDEN = 0.3;
const EAR_BOWL = 0.7;
const EAR_BOWL_SHADE = 0.5;
const EAR_SEAT_SINK = 0.05;
const EAR_BOWL_RIM = 0.2;
const EAR_FORWARD = 0.6;

/** The warp that packs a grid toward its middle: a straight line blended with a cube. */
function warp(share: number, linear: number): number {
  return linear * share + (1 - linear) * share * share * share;
}

/** A soft round falloff: 1 at the centre, near 0 a spread or two out. */
function falloff(dx: number, dy: number, spreadX: number, spreadY: number): number {
  return Math.exp(-((dx / spreadX) ** 2 + (dy / spreadY) ** 2));
}

/** Darkening along the fold from the side of the nose to the corner of the mouth, 0 to 1. */
function foldShade(face: FaceSculpt, x: number, y: number): number {
  const h = HUNDREDTH;
  const fromX = (face.nose.wing + face.nose.wingSize) * h;
  const fromY = face.nose.tipY * h;
  const toX = (face.lips.width + FOLD_PAST_MOUTH) * h;
  const toY = face.lips.y * h;
  const share = Math.min(1, Math.max(0, (y - fromY) / (toY - fromY)));
  return (
    falloff(Math.abs(x) - (fromX + (toX - fromX) * share), 0, FOLD_SPREAD, 1) * (y < fromY ? 1 : 0)
  );
}

/** Tone of the bare skin at a point on it: painted sockets, folds, temples, jaw and warm cheeks. */
export function skinTone(face: FaceSculpt, base: VertexColor, p: Point3): VertexColor {
  const h = HUNDREDTH;
  const [x, y, z] = p;
  const side = Math.abs(x);
  const front = smoothStep(0, 0.5, z);
  const socket = falloff(
    side - face.eye.x * h,
    y - face.eye.y * h,
    SOCKET_SPREAD_X,
    SOCKET_SPREAD_Y,
  );
  const jaw = smoothStep(JAW_SHADE_TOP, JAW_SHADE_BOTTOM, y);
  const shadow = falloff(
    x,
    y - (face.nose.tipY - face.nose.tip) * h,
    NOSE_SHADOW_WIDTH,
    NOSE_SHADOW_HEIGHT,
  );
  const temple = smoothStep(TEMPLE_FROM, TEMPLE_TO, side) * smoothStep(0, TEMPLE_UP, y);
  const shade =
    (1 - (1 - SOCKET_SHADE) * socket * front) *
    (1 - (1 - JAW_SHADE) * jaw) *
    (1 - (1 - NOSE_SHADOW) * shadow * front) *
    (1 - (1 - FOLD_SHADE) * foldShade(face, x, y) * front) *
    (1 - (1 - TEMPLE_SHADE) * temple);
  const cheek = falloff(side - face.cheek.x * h, y - face.cheek.y * h, BLUSH_SPREAD, BLUSH_SPREAD);
  const tip = falloff(x, y - face.nose.tipY * h, NOSE_TIP_SPREAD, NOSE_TIP_SPREAD);
  const warm = (BLUSH_SHARE * cheek + NOSE_TIP_BLUSH * tip) * front;
  return shadeColor(mixColor(base, toVertexColor(BLUSH_COLOR), warm), shade);
}

/** Appends one vertex of the bare skin; returns how far out it is, to start the next march from. */
function pushShellVertex(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  skin: VertexColor,
  angles: { yaw: number; pitch: number; near: number | undefined },
): number {
  const { yaw, pitch, near } = angles;
  const dx = Math.sin(yaw) * Math.cos(pitch);
  const dy = Math.sin(pitch);
  const dz = Math.cos(yaw) * Math.cos(pitch);
  const radius = surface.fullRadius(dx, dy, dz, near);
  const p: Point3 = [dx * radius, dy * radius, dz * radius];
  pushVertex(mesh, p, [dx, dy, dz], skinTone(face, skin, p), 'skin');
  return radius;
}

/** True when a place on the skin lies well under hair or beard, so nothing there can be seen. */
function hidden(surface: FaceSurface, mesh: MeshArrays, vertex: number): boolean {
  const x = mesh.positions[vertex * ITEM_3] ?? 0;
  const y = mesh.positions[vertex * ITEM_3 + 1] ?? 0;
  const z = mesh.positions[vertex * ITEM_3 + 2] ?? 0;
  if (surface.hairShare(x, y, z) === 1 && surface.hairLift(x, y, z) > HIDDEN_LIFT) return true;
  return surface.beardShare(x, y, z) === 1 && surface.beardLift(x, y) > HIDDEN_LIFT;
}

/** Makes the two ends of each shell row, which are one place, share one normal. */
function closeShellSeam(geometry: THREE.BufferGeometry): void {
  const normals = geometry.getAttribute('normal');
  const stride = SHELL_ROWS + 1;
  for (let r = 0; r <= SHELL_ROWS; r++) {
    const first = r;
    const last = SHELL_COLUMNS * stride + r;
    const x = normals.getX(first) + normals.getX(last);
    const y = normals.getY(first) + normals.getY(last);
    const z = normals.getZ(first) + normals.getZ(last);
    const length = Math.hypot(x, y, z) || 1;
    normals.setXYZ(first, x / length, y / length, z / length);
    normals.setXYZ(last, x / length, y / length, z / length);
  }
}

/** A bare skin under construction, one run of columns at a time. */
export interface ShellWork {
  mesh: MeshArrays;
  /** How far out each row of the last column came, to start the next column's marches from. */
  lastColumn: Array<number | undefined>;
  nextColumn: number;
}

/** Starts a bare skin. */
export function startShell(): ShellWork {
  return { mesh: emptyArrays(), lastColumn: [], nextColumn: 0 };
}

/** How many columns of points a shell has. */
export const SHELL_POINT_COLUMNS = SHELL_COLUMNS + 1;
/** The columns of a shell's build that one step does. */
export const SHELL_COLUMNS_PER_STEP = 16;

/** Builds the next run of a shell's columns; returns true when none are left. */
export function buildShellColumns(
  work: ShellWork,
  surface: FaceSurface,
  face: FaceSculpt,
  palette: FighterPalette,
): boolean {
  const skin = toVertexColor(palette.skin);
  const end = Math.min(work.nextColumn + SHELL_COLUMNS_PER_STEP, SHELL_COLUMNS + 1);
  for (let c = work.nextColumn; c < end; c++) {
    const yaw = Math.PI * warp((c / SHELL_COLUMNS) * 2 - 1, YAW_LINEAR);
    for (let r = 0; r <= SHELL_ROWS; r++) {
      const pitch = (Math.PI / 2) * warp((r / SHELL_ROWS) * 2 - 1, PITCH_LINEAR);
      const near = work.lastColumn[r];
      work.lastColumn[r] = pushShellVertex(work.mesh, surface, face, skin, { yaw, pitch, near });
    }
  }
  work.nextColumn = end;
  return end > SHELL_COLUMNS;
}

/** Joins a shell's columns into a surface, leaving out what lies well under hair or beard. */
export function finishShell(work: ShellWork, surface: FaceSurface): THREE.BufferGeometry {
  const { mesh } = work;
  const stride = SHELL_ROWS + 1;
  for (let c = 0; c < SHELL_COLUMNS; c++) {
    for (let r = 0; r < SHELL_ROWS; r++) {
      const a = c * stride + r;
      const b = a + stride;
      const covered = [a, b, a + 1, b + 1].every((vertex) => hidden(surface, mesh, vertex));
      if (covered) continue;
      if (c < SHELL_COLUMNS / 2) {
        if (r > 0) mesh.indices.push(a, b, b + 1);
        if (r < SHELL_ROWS - 1) mesh.indices.push(a, b + 1, a + 1);
      } else {
        if (r > 0) mesh.indices.push(a, b, a + 1);
        if (r < SHELL_ROWS - 1) mesh.indices.push(b, b + 1, a + 1);
      }
    }
  }
  const geometry = toGeometry(mesh, true);
  closeShellSeam(geometry);
  return geometry;
}

/** Appends one ear: a thick egg hinged at its front edge, with a bowl pressed into its outer face. */
function addEar(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  base: VertexColor,
  side: 1 | -1,
): void {
  const h = HUNDREDTH;
  const { ear } = face;
  const y = ear.y * h;
  const back = ear.back * h;
  const seat = surface.skinRadius(side, y, -back) / Math.hypot(1, y, back);
  const size = ear.size * h;
  const flare = ear.flare * h;
  const depth = size * EAR_DEPTH_SHARE;
  const first = mesh.positions.length / ITEM_3;
  for (let c = 0; c <= EAR_COLUMNS; c++) {
    const turn = (c / EAR_COLUMNS) * Math.PI * 2;
    for (let r = 0; r <= EAR_ROWS; r++) {
      const lat = (r / EAR_ROWS) * Math.PI;
      const cosine = Math.cos(lat);
      const up = Math.sign(cosine) * Math.abs(cosine) ** EAR_ROUNDNESS;
      const ring = Math.sin(lat) ** EAR_ROUNDNESS;
      const facing = ring * Math.sin(turn);
      const widen = 1 + EAR_TOP_WIDEN * up;
      const bowl = facing > 0 ? EAR_BOWL * facing * (1 - ring * ring * EAR_BOWL_RIM) : 0;
      const away = (1 + ring * Math.cos(turn) * widen) * depth;
      const thick = (facing - bowl) * EAR_THICK * size;
      const position: Point3 = [
        side * (seat - EAR_SEAT_SINK + thick * Math.cos(flare) + away * Math.sin(flare)),
        y + up * size,
        -back * seat + thick * Math.sin(flare) - away * Math.cos(flare) + depth * EAR_FORWARD,
      ];
      const tone = shadeColor(base, facing > 0 ? 1 - (1 - EAR_BOWL_SHADE) * facing * ring : 1);
      pushVertex(mesh, position, [side, 0, 0], tone, 'skin');
    }
  }
  const stride = EAR_ROWS + 1;
  for (let c = 0; c < EAR_COLUMNS; c++) {
    for (let r = 0; r < EAR_ROWS; r++) {
      const a = first + c * stride + r;
      const b = a + stride;
      if (side > 0) mesh.indices.push(a, b, a + 1, b, b + 1, a + 1);
      else mesh.indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
}

/** Builds both ears. */
export function buildEars(
  surface: FaceSurface,
  face: FaceSculpt,
  palette: FighterPalette,
): THREE.BufferGeometry | null {
  if (face.ear.size === 0) return null;
  const mesh = emptyArrays();
  const base = toVertexColor(palette.skin);
  addEar(mesh, surface, face, base, 1);
  addEar(mesh, surface, face, base, -1);
  return toGeometry(mesh, true);
}
