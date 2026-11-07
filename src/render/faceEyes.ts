/**
 * Eyes and brows of a sculpted head, which carry most of a caricature's expression. Each eye is a white
 * almond with a clipped iris, pupil and glint, framed by the ink lines of its lids and the bag below; a
 * brow is a domed, slightly ragged shape in the hair's colour.
 */

import type { FaceSculpt } from '../core/faceTypes';
import {
  addDisc,
  addLens,
  CREASE_HEIGHT,
  CREASE_WIDTH,
  creaseColor,
  type MeshArrays,
  type Point3,
  shadeColor,
  strokeOn,
  toVertexColor,
  type VertexColor,
} from './faceDrawing';
import type { FaceSurface } from './faceSurface';

const HUNDREDTH = 0.01;

const EYE_COLUMNS = 8;
const EYE_ROWS = 3;
const EYE_WHITE = 0xc4bbad;
const EYE_PROUD = 0.012;
const EYE_DOME = 0.014;
/** How far the lower lid drops, as a share of how far the upper lid rises. */
const EYE_LOWER_SHARE = 0.5;
/** Roundness of an eye's opening: below 1 is fuller toward its corners. */
const EYE_CURVE = 0.75;
/** How high in the opening the iris sits, with 0 the lower lid and 1 the upper. */
const IRIS_HEIGHT_SHARE = 0.6;
const IRIS_COLOR = 0x2a1a14;
const PUPIL_COLOR = 0x0b0708;
const GLINT_COLOR = 0xfffaf0;
const IRIS_PROUD = 0.028;
const PUPIL_PROUD = 0.032;
const GLINT_PROUD = 0.036;
const PUPIL_SHARE = 0.55;
const GLINT_SHARE = 0.2;
const GLINT_SHIFT = 0.36;
const DISC_POINTS = 10;

const LASH_COLOR = 0x1d1218;
const LASH_WIDTH = 0.013;
const LASH_HEIGHT = 0.012;
const LOWER_LID_WIDTH = 0.005;
const LID_LIFT = 0.026;
/** The upper lid: a band of skin between the eye and its fold, a shade darker than the face. */
const LID_SHADE = 0.86;
const LID_ROWS = 1;
const LID_PROUD = 0.016;
/** Where a bag runs across the eye, as shares of its width. */
const BAG_START = 0.1;
const BAG_SPAN = 0.8;
/** How far a bag sits below the lid, as shares of the eye's opening, at its ends and extra mid-way. */
const BAG_DROP = 0.75;
const BAG_SAG = 0.4;

const BROW_COLUMNS = 8;
const BROW_ROWS = 2;
const BROW_PROUD = 0.012;
const BROW_DOME = 0.03;
const BROW_FRINGE = 0.1;
const BROW_FRINGE_RATE = 26;
const BROW_DARKEN_PALE = 0.84;
const BROW_DARKEN_DARK = 0.7;
const PALE_HAIR_LIMIT = 0.5;
/** A brow's thickness tapers along it, thickest a little inside its middle. */
const BROW_TAPER_RATE = 1.15;
const BROW_TAPER_START = 0.12;
const BROW_TAPER_POWER = 0.6;

/** One eye of a head. */
interface EyeSite {
  mesh: MeshArrays;
  surface: FaceSurface;
  face: FaceSculpt;
  side: 1 | -1;
}

/** Where the top and bottom of an eye's opening are at a share across it (0 is inner, 1 outer). */
function eyeEdges(face: FaceSculpt, share: number): { x: number; top: number; bottom: number } {
  const { eye } = face;
  const h = HUNDREDTH;
  const across = share * 2 - 1;
  const swell = Math.max(0, 1 - across * across) ** EYE_CURVE;
  const centre = eye.y * h - eye.fall * h * across;
  return {
    x: eye.x * h + across * eye.width * h,
    top: centre + eye.open * h * swell,
    bottom: centre - eye.open * h * EYE_LOWER_SHARE * swell,
  };
}

/** Adds a round disc on the eye, clipped to its opening and raised off the surface. */
function addEyeDisc(
  site: EyeSite,
  centre: readonly [number, number],
  radius: number,
  proud: number,
  color: VertexColor,
): void {
  const { mesh, surface, face, side } = site;
  const h = HUNDREDTH;
  const clip = (x: number, y: number): Point3 => {
    const share = (x - (face.eye.x - face.eye.width) * h) / (2 * face.eye.width * h);
    const edges = eyeEdges(face, Math.min(1, Math.max(0, share)));
    const clipped = Math.min(edges.top, Math.max(edges.bottom, y));
    return [side * x, clipped, surface.outerFrontZ(side * x, clipped) + proud];
  };
  const rim: Point3[] = [];
  for (let i = 0; i < DISC_POINTS; i++) {
    const turn = (i / DISC_POINTS) * Math.PI * 2;
    rim.push(clip(centre[0] + Math.cos(turn) * radius * side, centre[1] + Math.sin(turn) * radius));
  }
  addDisc(mesh, clip(centre[0], centre[1]), rim, color, 'gloss');
}

/** Adds an eye's white, iris, pupil and glint. */
function addEyeball(site: EyeSite): void {
  const { mesh, surface, face, side } = site;
  const white = toVertexColor(EYE_WHITE);
  addLens(mesh, {
    columns: EYE_COLUMNS,
    rows: EYE_ROWS,
    point: (column, row) => {
      const edges = eyeEdges(face, column);
      const y = edges.bottom + (edges.top - edges.bottom) * row;
      const x = side * edges.x;
      const dome = EYE_DOME * Math.sin(column * Math.PI) * Math.sin(row * Math.PI);
      return [x, y, surface.outerFrontZ(x, y) + EYE_PROUD + dome];
    },
    color: () => white,
    finish: 'gloss',
    flip: side < 0,
  });
  const middle = eyeEdges(face, 1 / 2);
  const centre = [
    middle.x,
    middle.bottom + (middle.top - middle.bottom) * IRIS_HEIGHT_SHARE,
  ] as const;
  const iris = face.eye.iris * HUNDREDTH;
  addEyeDisc(site, centre, iris, IRIS_PROUD, toVertexColor(IRIS_COLOR));
  addEyeDisc(site, centre, iris * PUPIL_SHARE, PUPIL_PROUD, toVertexColor(PUPIL_COLOR));
  const glint = [centre[0] + iris * GLINT_SHIFT, centre[1] + iris * GLINT_SHIFT] as const;
  addEyeDisc(site, glint, iris * GLINT_SHARE, GLINT_PROUD, toVertexColor(GLINT_COLOR));
}

/** Adds the upper lid, a band of skin that hoods the eye up to its fold. */
function addUpperLid(site: EyeSite, skin: VertexColor): void {
  const { mesh, surface, face, side } = site;
  const tone = shadeColor(skin, LID_SHADE);
  addLens(mesh, {
    columns: EYE_COLUMNS,
    rows: LID_ROWS,
    point: (column, row) => {
      const edges = eyeEdges(face, column);
      const y = edges.top + LID_LIFT * row * Math.sin(column * Math.PI);
      const x = side * edges.x;
      return [x, y, surface.outerFrontZ(x, y) + LID_PROUD];
    },
    color: () => tone,
    finish: 'skin',
    flip: side < 0,
  });
}

/** Adds the ink lines round an eye: both lids, the fold above, and the bag below if it has one. */
function addEyeLines(site: EyeSite, skin: VertexColor): void {
  const { mesh, surface, face, side } = site;
  const h = HUNDREDTH;
  const on = (share: number, lift: number, edge: 'top' | 'bottom'): readonly [number, number] => {
    const edges = eyeEdges(face, share);
    return [side * edges.x, edges[edge] + lift];
  };
  const crease = creaseColor(skin);
  const lash = toVertexColor(LASH_COLOR);
  strokeOn(mesh, surface, (s) => on(s, 0, 'top'), LASH_WIDTH, LASH_HEIGHT, lash);
  strokeOn(mesh, surface, (s) => on(s, 0, 'bottom'), LOWER_LID_WIDTH, LASH_HEIGHT, crease);
  strokeOn(mesh, surface, (s) => on(s, LID_LIFT, 'top'), CREASE_WIDTH, CREASE_HEIGHT, crease);
  const bag = face.crease.bag * h;
  if (bag === 0) return;
  const under = (s: number): readonly [number, number] => {
    const edges = eyeEdges(face, BAG_START + s * BAG_SPAN);
    const drop = BAG_DROP + BAG_SAG * Math.sin(s * Math.PI);
    return [side * edges.x, edges.bottom - face.eye.open * h * drop];
  };
  strokeOn(mesh, surface, under, CREASE_WIDTH * bag, CREASE_HEIGHT * bag, crease);
}

/** Adds one brow: a fringed, domed shape in a darkened hair colour. */
function addBrow(site: EyeSite, hair: VertexColor): void {
  const { mesh, surface, face, side } = site;
  const h = HUNDREDTH;
  const { brow } = face;
  const pale = (hair[0] + hair[1] + hair[2]) / hair.length > PALE_HAIR_LIMIT;
  const color = shadeColor(hair, pale ? BROW_DARKEN_PALE : BROW_DARKEN_DARK);
  addLens(mesh, {
    columns: BROW_COLUMNS,
    rows: BROW_ROWS,
    point: (column, row) => {
      const x = side * (brow.x + brow.length * column) * h;
      const line = (brow.y + brow.arch * Math.sin(column * Math.PI) - brow.fall * column) * h;
      const along = Math.min(1, column * BROW_TAPER_RATE + BROW_TAPER_START);
      const taper = Math.sin(along * Math.PI) ** BROW_TAPER_POWER;
      const half = brow.thick * h * taper * (1 + BROW_FRINGE * Math.sin(column * BROW_FRINGE_RATE));
      const y = line + half * (row * 2 - 1);
      const dome = BROW_DOME * Math.sin(row * Math.PI) * taper;
      return [x, y, surface.outerFrontZ(x, y) + BROW_PROUD + dome];
    },
    color: () => color,
    finish: 'matteHair',
    flip: side < 0,
  });
}

/** Adds one side's eye and brow to the feature mesh. */
export function addEyeAndBrow(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  tones: { skin: VertexColor; hair: VertexColor },
  side: 1 | -1,
): void {
  const site: EyeSite = { mesh, surface, face, side };
  addEyeball(site);
  addUpperLid(site, tones.skin);
  addEyeLines(site, tones.skin);
  addBrow(site, tones.hair);
}
