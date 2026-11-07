/**
 * Assembles a sculpted caricature head from a fighter's face data: shell, nose, ears, neck, moustache
 * and drawn marks, merged into one rigid part like any other head. Geometry is built once per face in
 * head radii and copied at the fighter's size, so choosing a fighter again costs almost nothing.
 */

import * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import type { FighterPalette, FighterVisual } from '../core/types';
import { buildFaceMarks } from './faceFeatures';
import { buildBeard, buildHair } from './faceHair';
import { buildEars, buildShell } from './faceMesh';
import { buildMoustache } from './faceMouth';
import { createFaceSurface } from './faceSurface';
import { barGeometry, PartBuilder, type RigMaterials, taperOf } from './rigParts';

/** How far a sculpted head rides above where a round head would, to clear its chin off the chest. */
export const SCULPTED_HEAD_LIFT = 0.55;

const HUNDREDTH = 0.01;
const HALF = 0.5;
/** The plain cap, in head radii: how far past the skull it sits, how tall, and how it lies. */
const CAP_GROWTH = -0.02;
const CAP_HEIGHT = 0.34;
const CAP_SEAT = 0.55;
const CAP_TOP_SHARE = 0.72;
const CAP_TILT = -0.2;
const CAP_DEPTH_STRETCH = 1.46;
const CAP_CREASE_SHADE = 0.72;
const CAP_CREASE_LENGTH = 1.1;
const CAP_CREASE_RADIUS = 0.018;

/** The geometry of one face at unit radius. */
interface UnitHead {
  lit: readonly THREE.BufferGeometry[];
  marks: THREE.BufferGeometry;
}

const unitHeads = new WeakMap<FaceSculpt, UnitHead>();

/** The face's geometry at unit radius, built the first time it is asked for. */
function unitHeadOf(face: FaceSculpt, palette: FighterPalette): UnitHead {
  const known = unitHeads.get(face);
  if (known !== undefined) return known;
  const surface = createFaceSurface(face);
  const optional = [
    buildEars(surface, face, palette),
    buildBeard(surface, face, palette),
    buildMoustache(surface, face, palette),
  ].filter((geometry) => geometry !== null);
  const lit = [buildShell(surface, face, palette), buildHair(surface, face, palette), ...optional];
  const head = { lit, marks: buildFaceMarks(surface, face, palette) };
  unitHeads.set(face, head);
  return head;
}

/** Gets a face's geometry ready ahead of time, so a later build of this head costs almost nothing. */
export function prepareSculptedHead(face: FaceSculpt, palette: FighterPalette): void {
  unitHeadOf(face, palette);
}

/** Adds the plain cap, sitting on the skull: one colour with a crease on top, no text or symbol. */
function addFittedCap(part: PartBuilder, face: FaceSculpt, radius: number, color: number): void {
  const { skull } = face;
  const width = (skull.width * HUNDREDTH + CAP_GROWTH) * radius;
  const height = CAP_HEIGHT * radius;
  const y = (skull.rise * HUNDREDTH + skull.height * HUNDREDTH * CAP_SEAT) * radius + height * HALF;
  const tilt = [CAP_TILT, 0, 0] as const;
  const z = -skull.back * HUNDREDTH * radius;
  part.solid(taperOf(width * CAP_TOP_SHARE, width, height), color, {
    position: [0, y, z],
    rotation: tilt,
    scale: [1, 1, CAP_DEPTH_STRETCH],
    finish: 'cloth',
  });
  const crease = new THREE.Color(color).multiplyScalar(CAP_CREASE_SHADE).getHex();
  part.unlit(barGeometry(width * CAP_CREASE_LENGTH, radius * CAP_CREASE_RADIUS), crease, {
    position: [0, y + height * HALF, z],
    rotation: [CAP_TILT, Math.PI * HALF, 0],
  });
}

/** Builds a sculpted head as one merged part, with the head's centre at the group's origin. */
export function buildSculptedHead(
  face: FaceSculpt,
  visual: Pick<FighterVisual, 'palette' | 'worn'>,
  radius: number,
  materials: RigMaterials,
): THREE.Group {
  const { palette } = visual;
  const unit = unitHeadOf(face, palette);
  const part = new PartBuilder();
  if (visual.worn.includes('plainCap')) addFittedCap(part, face, radius, palette.accent);
  for (const geometry of unit.lit) part.prepared(geometry.clone().scale(radius, radius, radius));
  part.preparedFeature(unit.marks.clone().scale(radius, radius, radius));
  return part.build(materials);
}
