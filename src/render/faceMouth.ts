/**
 * Mouth and moustache of a sculpted head. The lips are two lenses over a dark mouth and a band of teeth,
 * all rising to the corners by the smile, and the moustache is one lit lens lying proud of skin or beard.
 * Nothing here moves: a fighter's expression is the one the face data gives.
 */

import type * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import type { FighterPalette } from '../core/types';
import {
  addLens,
  CREASE_HEIGHT,
  emptyArrays,
  type MeshArrays,
  mixColor,
  shadeColor,
  strokeOn,
  toGeometry,
  toVertexColor,
  type VertexColor,
} from './faceDrawing';
import type { FaceSurface } from './faceSurface';

const HUNDREDTH = 0.01;

const LIP_COLOR = 0x9a4a4a;
const LOWER_LIP_LIGHT = 1.16;
const MOUTH_DARK = 0x3a1518;
const TEETH_COLOR = 0xf4efe2;
const LINE_DARK = 0x3a1b1d;
const LIP_COLUMNS = 10;
const LIP_ROWS = 2;
const LIP_PROUD = 0.012;
const LIP_DOME = 0.02;
const MOUTH_PROUD = 0.01;
const TEETH_PROUD = 0.016;
const TEETH_SHARE = 0.62;
const LINE_WIDTH = 0.007;
/** Fullness of a lip along its width: below 1 keeps it thick toward the corners. */
const LIP_CURVE = 0.6;
/** Share of an open mouth above the mouth line. */
const OPEN_ABOVE = 0.2;
/** The dip in the middle of the top lip. */
const BOW_DIP = 0.34;
const BOW_WIDTH = 0.16;

const MOUSTACHE_COLUMNS = 14;
const MOUSTACHE_ROWS = 3;
const MOUSTACHE_FRINGE = 0.005;
const MOUSTACHE_FRINGE_RATE = 60;
const MOUSTACHE_STREAK = 0.2;
const MOUSTACHE_STREAK_RATE = 60;
const GREY_COLOR = 0xb9b7b4;
const MOUSTACHE_PROUD = 0.008;
/** Below 1 keeps the ends of a moustache round rather than pointed. */
const MOUSTACHE_END_ROUND = 0.6;
const MOUSTACHE_END_POWER = 6;
const CENTRE_DIP = 0.3;
const CENTRE_DIP_WIDTH = 0.1;

/** A height along the mouth, from a share across it. */
type MouthCurve = (column: number) => number;

/** Fullness of a lip at a share across the mouth. */
function lipSwell(column: number): number {
  const across = column * 2 - 1;
  return Math.max(0, 1 - across * across) ** LIP_CURVE;
}

/** Adds one lens of the mouth between two curves, following the skin. */
function addMouthLens(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  curves: { lower: MouthCurve; upper: MouthCurve },
  raised: { proud: number; dome: number },
  color: VertexColor,
): void {
  addLens(mesh, {
    columns: LIP_COLUMNS,
    rows: LIP_ROWS,
    point: (column, row) => {
      const bottom = curves.lower(column);
      const y = bottom + (curves.upper(column) - bottom) * row;
      const x = (column * 2 - 1) * face.lips.width * HUNDREDTH;
      const lift = raised.proud + raised.dome * Math.sin(row * Math.PI) * lipSwell(column);
      return [x, y, surface.noseFrontZ(x, y) + lift];
    },
    color: () => color,
    finish: 'gloss',
    flip: false,
  });
}

/** Adds the lips, and the teeth when the mouth is open. */
export function addLips(mesh: MeshArrays, surface: FaceSurface, face: FaceSculpt): void {
  const h = HUNDREDTH;
  const { lips } = face;
  const line: MouthCurve = (c) => (lips.y + lips.smile * (c * 2 - 1) ** 2) * h;
  const above: MouthCurve = (c) => line(c) + lips.open * h * OPEN_ABOVE * lipSwell(c);
  const below: MouthCurve = (c) => line(c) - lips.open * h * lipSwell(c);
  const bow: MouthCurve = (c) => 1 - BOW_DIP * Math.exp(-(((c * 2 - 1) / BOW_WIDTH) ** 2));
  const add = (
    lower: MouthCurve,
    upper: MouthCurve,
    proud: number,
    dome: number,
    color: VertexColor,
  ): void => addMouthLens(mesh, surface, face, { lower, upper }, { proud, dome }, color);
  if (lips.open > 0) {
    add(below, above, MOUTH_PROUD, 0, toVertexColor(MOUTH_DARK));
    const teeth: MouthCurve = (c) => above(c) - (above(c) - below(c)) * TEETH_SHARE;
    add(teeth, above, TEETH_PROUD, 0, toVertexColor(TEETH_COLOR));
  }
  const lip = toVertexColor(LIP_COLOR);
  const upperEdge: MouthCurve = (c) => above(c) + lips.upper * h * lipSwell(c) * bow(c);
  const lowerEdge: MouthCurve = (c) => below(c) - lips.lower * h * lipSwell(c);
  add(above, upperEdge, LIP_PROUD, LIP_DOME, lip);
  add(lowerEdge, below, LIP_PROUD, LIP_DOME, shadeColor(lip, LOWER_LIP_LIGHT));
  const across = (s: number): number => (s * 2 - 1) * lips.width * h;
  const mouthLine = (s: number): readonly [number, number] => [across(s), above(s)];
  strokeOn(mesh, surface, mouthLine, LINE_WIDTH, CREASE_HEIGHT, toVertexColor(LINE_DARK));
}

/** Builds a moustache, which is lit like the rest of the hair and sits proud of beard or skin. */
export function buildMoustache(
  surface: FaceSurface,
  face: FaceSculpt,
  palette: FighterPalette,
): THREE.BufferGeometry | null {
  const { moustache } = face;
  if (moustache === null) return null;
  const mesh = emptyArrays();
  const h = HUNDREDTH;
  const hair = toVertexColor(palette.hair);
  const base = mixColor(hair, toVertexColor(GREY_COLOR), moustache.greyPct * h);
  addLens(mesh, {
    columns: MOUSTACHE_COLUMNS,
    rows: MOUSTACHE_ROWS,
    point: (column, row) => {
      const across = column * 2 - 1;
      const x = across * moustache.width * h;
      const centre = (moustache.y - moustache.droop * across * across) * h;
      const swell = Math.max(0, 1 - across ** MOUSTACHE_END_POWER) ** MOUSTACHE_END_ROUND;
      const dip = 1 - CENTRE_DIP * Math.exp(-((across / CENTRE_DIP_WIDTH) ** 2));
      const half = moustache.height * h * swell * dip;
      const fringe = MOUSTACHE_FRINGE * Math.sin(column * MOUSTACHE_FRINGE_RATE) * (1 - row);
      const y = centre + half * (row * 2 - 1) - fringe * swell;
      const dome = moustache.thick * h * Math.sin(row * Math.PI) * swell;
      return [x, y, surface.outerFrontZ(x, y) + MOUSTACHE_PROUD + dome];
    },
    color: (column) => {
      const streak = (1 + Math.sin(column * MOUSTACHE_STREAK_RATE)) / 2;
      return shadeColor(base, 1 - MOUSTACHE_STREAK * streak);
    },
    finish: 'hair',
    flip: false,
  });
  return toGeometry(mesh, true);
}
