/**
 * Hair and beard of a sculpted head as their own lit surfaces. Each mesh starts exactly on its edge, the
 * hairline or the beard line, so the edge stays crisp at any size, however coarse the skin below it. The
 * hair's grid runs from the hairline up to the crown, the way short hair lies on a head.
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
import { curveAt, type FaceSurface, smoothStep } from './faceSurface';

const HUNDREDTH = 0.01;
const SEARCH_STEPS = 10;
/** A radius known to lie outside any jaw, to start the beard line's searches from. */
const EDGE_SEARCH_NEAR = 1.2;
const GRAIN_A = 129.898;
const GRAIN_B = 78.233;
const GRAIN_SCALE = 437.585;

const HAIR_COLUMNS = 48;
const HAIR_ROWS = 10;
/** Share of a straight line in the warp of the columns: lower packs more of them toward the face. */
const YAW_PACK = 0.5;
const HAIR_RAMP = 0.12;
/** A pitch at or above this means hair all the way over the top, in hundredths of a radian. */
const FULL_CROWN = 157;
const CROWN_RAMP_SHARE = 0.3;
/** Hair has no thickness where its band narrows to nothing, in radians of band. */
const BAND_OPEN = 0.12;
/** Times the strand pattern repeats across a whole hair or beard mesh. */
const STRAND_TILES = 7;
const HAIR_EDGE_SHADE = 0.86;
const LOCK_SHADE = 0.84;
const LOCK_ROOT_SHADE = 0.9;

const BEARD_COLUMNS = 40;
const BEARD_ROWS = 9;
const BEARD_BOTTOM_PITCH = -1.5;
const BEARD_TOP_PITCH = 0.5;
const BEARD_RAMP = 0.16;
const BEARD_END_RAMP = 0.42;
/** A beard always stands this far off the skin, so the skin's coarser facets cannot saw through its edge. */
const BEARD_LEAST_LIFT = 0.014;
const BEARD_SCALLOP = 0.007;
const BEARD_SCALLOP_RATE = 17;
const BEARD_SHADE = 0.86;
const BEARD_STRAND_RATE = 64;
const BEARD_WAVE = 0.8;
const BEARD_ROOT_SHADE = 0.84;
const BEARD_GREY = 0xdcdbd8;
const BEARD_GREY_FLOOR = 0.45;
const BEARD_GREY_BAND = 0.55;
/** How much skin shows through a beard at its top edge, and over what share of its rows. */
const BEARD_THIN_TOP = 0.32;
const BEARD_THIN_ROWS = 0.3;

const GREY_COLOR = 0xa8a7a6;
const SALT_COLOR = 0xc8c7c4;
/** Hair is grey by its full share below the low height, in head radii, and not at all above the high. */
const GREY_LOW = 0.15;
const GREY_HIGH = 0.72;
/** Hair is thin across the front and crown, and full from these yaws round to the back. */
const SPARSE_FULL_YAW = 0.7;
const SPARSE_END_YAW = 1.7;
const SPARSE_FLOOR = 0.35;
const SPARSE_WISP = 0.65;
const WISP_RATE = 34;
/** Thin hair fades further into the scalp as it nears the hairline, leaving no hard rim. */
const SPARSE_EDGE = 0.8;
const SPARSE_EDGE_SHARE = 0.4;
/** A parting shows as a pale line across the front of the head. */
const PART_END_YAW = 1.3;
const PART_END_SHARE = 0.28;
const PART_LINE_WIDTH = 0.022;
const PART_SHOW = 0.2;

/** Repeatable speckle from 0 to 1 at a place, so grey in hair falls strand by strand and never in bands. */
function grain(a: number, b: number): number {
  const wave = Math.sin(a * GRAIN_A + b * GRAIN_B) * GRAIN_SCALE;
  return wave - Math.floor(wave);
}

/** Colour of a lock of hair at a column: bands of light and shade that run with the comb. */
function lockTone(base: VertexColor, column: number, row: number, locks: number): VertexColor {
  const band = 0.5 + 0.5 * Math.sin(column * locks * Math.PI);
  const strand = LOCK_SHADE + (1 - LOCK_SHADE) * band;
  const root = LOCK_ROOT_SHADE + (1 - LOCK_ROOT_SHADE) * row;
  const edge = HAIR_EDGE_SHADE + (1 - HAIR_EDGE_SHADE) * smoothStep(0, HAIR_RAMP, row);
  return shadeColor(base, strand * root * edge);
}

/** Finishes a hair colour: grey low on the sides, scalp through thin hair, and the line of a parting. */
function hairTone(
  face: FaceSculpt,
  tones: { lock: VertexColor; skin: VertexColor },
  place: { x: number; y: number; yaw: number; share: number },
): VertexColor {
  const { hair } = face;
  const h = HUNDREDTH;
  const grey = hair.greyPct * h * (1 - smoothStep(GREY_LOW, GREY_HIGH, place.y));
  const salt = hair.saltPct * h * grain(place.yaw, place.share);
  let color = mixColor(tones.lock, toVertexColor(SALT_COLOR), salt);
  color = mixColor(color, toVertexColor(GREY_COLOR), grey);
  const crownward = 1 - smoothStep(SPARSE_FULL_YAW, SPARSE_END_YAW, Math.abs(place.yaw));
  const wisp = (1 + Math.sin(place.yaw * WISP_RATE)) / 2;
  const hairlineFade = 1 + SPARSE_EDGE * (1 - smoothStep(0, SPARSE_EDGE_SHARE, place.share));
  const strength = (SPARSE_FLOOR + wisp * SPARSE_WISP) * hairlineFade;
  const scalp = Math.min(1, hair.sparsePct * h * crownward * strength);
  color = mixColor(color, tones.skin, scalp);
  const beyond = place.share > PART_END_SHARE || Math.abs(place.yaw) > PART_END_YAW;
  if (hair.partDepth === 0 || beyond) return color;
  const off = (place.x - hair.partX * h) / PART_LINE_WIDTH;
  return mixColor(color, tones.skin, PART_SHOW * Math.exp(-off * off));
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

/** Thins hair to nothing as it nears a bald crown, so the band of hair has no rim on top. */
function crownRamp(face: FaceSculpt, share: number): number {
  if (face.hair.crown >= FULL_CROWN) return 1;
  return smoothStep(1, 1 - CROWN_RAMP_SHARE, share);
}

/** Adds the hair: columns round the head, each from its place on the hairline up to the crown. */
export function buildHair(
  surface: FaceSurface,
  face: FaceSculpt,
  palette: FighterPalette,
): THREE.BufferGeometry {
  const mesh = emptyArrays();
  const base = toVertexColor(palette.hair);
  const skin = toVertexColor(palette.skin);
  for (let c = 0; c <= HAIR_COLUMNS; c++) {
    const across = (c / HAIR_COLUMNS) * 2 - 1;
    const yaw = Math.PI * (YAW_PACK * across + (1 - YAW_PACK) * across ** 3);
    const edge = curveAt(face.hair.hairline, yaw);
    let near: number | undefined;
    for (let r = 0; r <= HAIR_ROWS; r++) {
      const share = r / HAIR_ROWS;
      const top = face.hair.crown * HUNDREDTH;
      const pitch = edge + (Math.max(edge, top) - edge) * share;
      const dx = Math.sin(yaw) * Math.cos(pitch);
      const dy = Math.sin(pitch);
      const dz = Math.cos(yaw) * Math.cos(pitch);
      near = surface.skinRadius(dx, dy, dz, near);
      const out =
        near +
        surface.hairLift(dx, dy, dz) *
          smoothStep(0, HAIR_RAMP, share) *
          crownRamp(face, share) *
          smoothStep(0, BAND_OPEN, top - edge);
      const p: Point3 = [dx * out, dy * out, dz * out];
      const lock = lockTone(base, c / HAIR_COLUMNS, share, face.hair.locks);
      const tone = hairTone(face, { lock, skin }, { x: p[0], y: p[1], yaw, share });
      pushVertex(mesh, p, [dx, dy, dz], tone, 'matteHair', [
        (c / HAIR_COLUMNS) * STRAND_TILES,
        share,
      ]);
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
    const radius = surface.skinRadius(dx, dy, dz, EDGE_SEARCH_NEAR);
    if (dy * radius < curveAt(beard.edge, Math.abs(dx * radius))) low = middle;
    else high = middle;
  }
  return low;
}

/** Colour of a beard at a column and row: wavy strands, with skin showing through near its top edge. */
function beardTone(
  base: VertexColor,
  skin: VertexColor,
  greyShare: number,
  column: number,
  row: number,
): VertexColor {
  const wave = BEARD_WAVE * Math.sin(row * Math.PI * 2);
  const band = 0.5 + 0.5 * Math.sin(column * BEARD_STRAND_RATE + wave);
  const root = BEARD_ROOT_SHADE + (1 - BEARD_ROOT_SHADE) * smoothStep(0, 0.3, row);
  const greyed = mixColor(
    base,
    toVertexColor(BEARD_GREY),
    greyShare * (BEARD_GREY_FLOOR + grain(column, row) * BEARD_GREY_BAND),
  );
  const strand = shadeColor(greyed, (BEARD_SHADE + (1 - BEARD_SHADE) * band) * root);
  const thin = BEARD_THIN_TOP * (1 - smoothStep(0, BEARD_THIN_ROWS, row));
  return mixColor(strand, skin, thin);
}

/** Adds a beard: columns round the jaw, from the beard line down under the chin. */
export function buildBeard(
  surface: FaceSurface,
  face: FaceSculpt,
  palette: FighterPalette,
): THREE.BufferGeometry | null {
  const { beard } = face;
  if (beard === null) return null;
  const mesh = emptyArrays();
  const base = toVertexColor(palette.hair);
  const skinColor = toVertexColor(palette.skin);
  const limit = beard.backYaw * HUNDREDTH;
  for (let c = 0; c <= BEARD_COLUMNS; c++) {
    const column = c / BEARD_COLUMNS;
    const across = column * 2 - 1;
    const yaw = across * limit;
    const scallop = BEARD_SCALLOP * Math.abs(Math.sin(across * BEARD_SCALLOP_RATE));
    const edge = beardEdgePitch(surface, face, yaw) + scallop;
    const endRamp = smoothStep(0, BEARD_END_RAMP, 1 - Math.abs(across));
    let near: number | undefined;
    for (let r = 0; r <= BEARD_ROWS; r++) {
      const share = r / BEARD_ROWS;
      const pitch = edge + (BEARD_BOTTOM_PITCH - edge) * share;
      const dx = Math.sin(yaw) * Math.cos(pitch);
      const dy = Math.sin(pitch);
      const dz = Math.cos(yaw) * Math.cos(pitch);
      const skin = surface.skinRadius(dx, dy, dz, near);
      near = skin;
      const x = dx * skin;
      const y = dy * skin;
      const grown = surface.beardLift(x, y) * smoothStep(0, BEARD_RAMP, share) * endRamp;
      const lift = Math.max(grown, BEARD_LEAST_LIFT);
      const out = skin + lift;
      const p: Point3 = [dx * out, dy * out, dz * out];
      pushVertex(
        mesh,
        p,
        [dx, dy, dz],
        beardTone(base, skinColor, beard.greyPct * HUNDREDTH, column, share),
        'matteHair',
        [column * STRAND_TILES, share],
      );
    }
  }
  pushGrid(mesh, 0, BEARD_COLUMNS, BEARD_ROWS, true);
  return toGeometry(mesh, true);
}
