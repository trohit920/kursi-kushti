/**
 * The drawn marks of a sculpted head, gathered into its feature mesh: eyes and brows, lips, the creases of
 * the forehead, eye corners and cheeks, nostrils and glasses. A cartoon reads through these more than
 * through shape, and the feature material keeps them legible in any arena's light.
 */

import type * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import type { FighterPalette } from '../core/types';
import {
  addWire,
  CREASE_HEIGHT,
  CREASE_WIDTH,
  creaseColor,
  emptyArrays,
  type MeshArrays,
  type Point3,
  strokeOn,
  toGeometry,
  toVertexColor,
  type VertexColor,
} from './faceDrawing';
import { addEyeAndBrow } from './faceEyes';
import { addLips } from './faceMouth';
import type { FaceSurface } from './faceSurface';

const HUNDREDTH = 0.01;
const SIDES = [1, -1] as const;

/** Heights of the forehead lines above the brow, their span along it, and how far their ends drop. */
const FOREHEAD_LIFTS: readonly number[] = [0.2, 0.32];
const FOREHEAD_SPAN_SHARE = 0.7;
const FOREHEAD_BEND = 0.02;
const FOREHEAD_BEND_RATE = 1.6;
/** Crow's feet: how far they start beyond the eye, how long they run, and how each one rises. */
const CROW_GAP = 0.03;
const CROW_LENGTH = 0.1;
const CROW_RISES: readonly number[] = [0.05, -0.03];
const CROW_RISE_START = 0.4;
/** The fold from nose to mouth: its offsets from nose and mouth, and how far it bows out. */
const FOLD_NOSE_GAP = 0.01;
const FOLD_NOSE_DROP = 0.03;
const FOLD_MOUTH_GAP = 0.05;
const FOLD_MOUTH_DROP = 0.04;
const FOLD_BOW = 0.035;

const NOSTRIL_COLOR = 0x4a2820;
const NOSTRIL_WIDTH = 0.012;
const NOSTRIL_HEIGHT = 0.008;
const NOSTRIL_SHIFT = 0.05;
const NOSTRIL_RUN_SHARE = 0.7;
const NOSTRIL_INSET = 0.4;
const NOSTRIL_DROP_SHARE = 0.72;
const NOSTRIL_ARCH = 0.012;

const FRAME_POINTS = 16;
/** How high on a lens a browline's top bar starts, as a share of its half height. */
const BAR_FROM_SHARE = 0.4;
/** A frame's wire radius, as a share of the measure in the face data. */
const FRAME_THIN = 0.65;
const FRAME_CURVE = 0.42;
/** Below 1 squares off a lens from an ellipse toward a rectangle. */
const FRAME_POWER = 0.42;
/** Places across a lens, as shares of its half size, that it must clear; the nose side rests on the nose. */
const LENS_ACROSS: readonly number[] = [-0.3, 0, 0.5, 1];
const LENS_UP: readonly number[] = [-1, -0.5, 0, 0.5, 1];
const FRAME_STANDOFF = 0.025;
/** How far a frame rides above whatever it would otherwise sink into, such as the nose. */
const FRAME_RIDE = 0.016;
/** How far out a temple ends, as a share of the head's half width at its height, by the ear. */
const TEMPLE_ON_HEAD = 1.02;
const TEMPLE_STEPS = 3;
const HINGE_HEIGHT_SHARE = 0.5;
const BRIDGE_HEIGHT_SHARE = 0.32;
const BRIDGE_ARCH = 0.018;

/** Adds the lines across the forehead. */
function addForehead(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  tone: VertexColor,
): void {
  const h = HUNDREDTH;
  const { crease, brow } = face;
  if (crease.forehead === 0) return;
  const span = (brow.x + brow.length * FOREHEAD_SPAN_SHARE) * h;
  for (const lift of FOREHEAD_LIFTS) {
    const y = (brow.y + brow.arch) * h + lift;
    const line = (s: number): readonly [number, number] => {
      const across = s * 2 - 1;
      return [across * span, y + FOREHEAD_BEND * Math.cos(across * FOREHEAD_BEND_RATE)];
    };
    strokeOn(mesh, surface, line, CREASE_WIDTH * crease.forehead * h, CREASE_HEIGHT, tone);
  }
}

/** Adds the crow's feet at one eye's outer corner. */
function addCrowsFeet(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  tone: VertexColor,
  side: 1 | -1,
): void {
  const h = HUNDREDTH;
  const { crease, eye } = face;
  if (crease.crow === 0) return;
  const startX = (eye.x + eye.width) * h + CROW_GAP;
  const baseY = (eye.y - eye.fall) * h;
  for (const rise of CROW_RISES) {
    const line = (s: number): readonly [number, number] => [
      side * (startX + s * CROW_LENGTH),
      baseY + rise * (CROW_RISE_START + s),
    ];
    strokeOn(mesh, surface, line, CREASE_WIDTH * crease.crow * h, CREASE_HEIGHT, tone);
  }
}

/** Adds the fold that runs from one side of the nose to the corner of the mouth. */
function addSmileFold(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  tone: VertexColor,
  side: 1 | -1,
): void {
  const h = HUNDREDTH;
  const { crease, nose, lips } = face;
  if (crease.smile === 0) return;
  const fromX = (nose.wing + nose.wingSize) * h + FOLD_NOSE_GAP;
  const toX = lips.width * h + FOLD_MOUTH_GAP;
  const fromY = nose.tipY * h - FOLD_NOSE_DROP;
  const toY = (lips.y + lips.smile) * h - FOLD_MOUTH_DROP;
  const line = (s: number): readonly [number, number] => [
    side * (fromX + (toX - fromX) * s + FOLD_BOW * Math.sin(s * Math.PI)),
    fromY + (toY - fromY) * s,
  ];
  strokeOn(mesh, surface, line, CREASE_WIDTH * crease.smile * h, CREASE_HEIGHT, tone);
}

/** Adds one nostril as a short dark curve under the tip of the nose. */
function addNostril(mesh: MeshArrays, surface: FaceSurface, face: FaceSculpt, side: 1 | -1): void {
  const h = HUNDREDTH;
  const { nose } = face;
  const reach = (nose.wing * h - NOSTRIL_SHIFT * NOSTRIL_INSET) * NOSTRIL_RUN_SHARE;
  const y = (nose.tipY - nose.tip * NOSTRIL_DROP_SHARE) * h;
  const line = (s: number): readonly [number, number] => [
    side * (NOSTRIL_SHIFT + reach * s),
    y + NOSTRIL_ARCH * Math.sin(s * Math.PI),
  ];
  strokeOn(mesh, surface, line, NOSTRIL_WIDTH, NOSTRIL_HEIGHT, toVertexColor(NOSTRIL_COLOR));
}

/** Adds one lens frame and its temple to the mesh, along a curved front. */
function addLensFrame(
  mesh: MeshArrays,
  surface: FaceSurface,
  face: FaceSculpt,
  depthAt: (x: number, y: number) => number,
  side: 1 | -1,
): void {
  const { glasses } = face;
  if (glasses === null) return;
  const h = HUNDREDTH;
  const color = toVertexColor(glasses.color);
  const frame = glasses.frame * h * FRAME_THIN;
  const rim: Point3[] = [];
  for (let i = 0; i < FRAME_POINTS; i++) {
    const turn = (i / FRAME_POINTS) * Math.PI * 2;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const x = side * (glasses.x + glasses.width * Math.sign(c) * Math.abs(c) ** FRAME_POWER) * h;
    const y = (glasses.y + glasses.height * Math.sign(s) * Math.abs(s) ** FRAME_POWER) * h;
    rim.push([x, y, depthAt(x, y)]);
  }
  addWire(mesh, rim, frame, color, 'metal', true);
  if (glasses.topBar > 0) {
    const top = rim.filter(([, y]) => y > (glasses.y + glasses.height * BAR_FROM_SHARE) * h);
    const across = [...top].sort((a, b) => a[0] - b[0]);
    addWire(mesh, across, (glasses.frame + glasses.topBar) * h * FRAME_THIN, color, 'hard', false);
  }
  const hingeX = side * (glasses.x + glasses.width) * h;
  const hingeY = (glasses.y + glasses.height * HINGE_HEIGHT_SHARE) * h;
  const hingeZ = depthAt(hingeX, hingeY);
  const radius = surface.skinRadius(1, hingeY, 0);
  const sideX = side * Math.sqrt(Math.max(0, radius * radius - hingeY * hingeY)) * TEMPLE_ON_HEAD;
  const temple: Point3[] = [];
  for (let i = 0; i <= TEMPLE_STEPS; i++) {
    const share = i / TEMPLE_STEPS;
    temple.push([hingeX + (sideX - hingeX) * share, hingeY, hingeZ * (1 - share)]);
  }
  addWire(mesh, temple, frame, color, 'metal', false);
}

/** How far forward a lens must stand to clear the face behind it, measured at the eye's own width. */
function lensClearance(surface: FaceSurface, face: FaceSculpt): number {
  const { glasses, eye } = face;
  const h = HUNDREDTH;
  if (glasses === null) return 0;
  let furthest = 0;
  for (const across of LENS_ACROSS) {
    for (const up of LENS_UP) {
      const x = (glasses.x + glasses.width * across) * h;
      const y = (glasses.y + glasses.height * up) * h;
      const curve = FRAME_CURVE * (x * x - (eye.x * h) ** 2);
      furthest = Math.max(furthest, surface.outerFrontZ(x, y) + curve);
    }
  }
  return furthest;
}

/** Adds spectacle frames, bridge and temples, on a gentle curve that rides over anything in its way. */
function addGlasses(mesh: MeshArrays, surface: FaceSurface, face: FaceSculpt): void {
  const { glasses, eye } = face;
  if (glasses === null) return;
  const h = HUNDREDTH;
  const baseZ = lensClearance(surface, face) + FRAME_STANDOFF;
  const depthAt = (x: number, y: number): number =>
    Math.max(
      baseZ - FRAME_CURVE * x * x + FRAME_CURVE * (eye.x * h) ** 2,
      surface.outerFrontZ(x, y) + FRAME_RIDE,
    );
  for (const side of SIDES) addLensFrame(mesh, surface, face, depthAt, side);
  const inner = (glasses.x - glasses.width) * h;
  const bridge: Point3[] = [];
  for (let i = 0; i <= TEMPLE_STEPS; i++) {
    const across = (i / TEMPLE_STEPS) * 2 - 1;
    const x = across * inner;
    const arch = BRIDGE_ARCH * (1 - across * across);
    const y = (glasses.y + glasses.height * BRIDGE_HEIGHT_SHARE) * h + arch;
    bridge.push([x, y, depthAt(x, y)]);
  }
  const wire = glasses.frame * h * FRAME_THIN;
  addWire(mesh, bridge, wire, toVertexColor(glasses.color), 'metal', false);
}

/** Builds the feature mesh of a head, everything that is drawn rather than sculpted. */
export function buildFaceMarks(
  surface: FaceSurface,
  face: FaceSculpt,
  palette: FighterPalette,
): THREE.BufferGeometry {
  const mesh = emptyArrays();
  const skin = toVertexColor(palette.skin);
  const tones = { skin, hair: toVertexColor(palette.hair) };
  const crease = creaseColor(skin);
  addForehead(mesh, surface, face, crease);
  for (const side of SIDES) {
    addEyeAndBrow(mesh, surface, face, tones, side);
    addCrowsFeet(mesh, surface, face, crease, side);
    addSmileFold(mesh, surface, face, crease, side);
    addNostril(mesh, surface, face, side);
  }
  addLips(mesh, surface, face);
  addGlasses(mesh, surface, face);
  return toGeometry(mesh, true);
}
