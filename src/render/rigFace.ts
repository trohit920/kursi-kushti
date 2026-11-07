/**
 * Assembles a sculpted caricature head from a fighter's face data: shell, nose, ears, neck, moustache
 * and drawn marks, merged into one rigid part like any other head. Geometry is built once per face in
 * head radii, in short steps that can run between other work, and copied at the fighter's size.
 */

import * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import type { FighterPalette, FighterVisual } from '../core/types';
import { buildFaceMarks } from './faceFeatures';
import { buildBeard, buildHair } from './faceHair';
import {
  buildEars,
  buildShellColumns,
  finishShell,
  SHELL_COLUMNS_PER_STEP,
  SHELL_POINT_COLUMNS,
  startShell,
} from './faceMesh';
import { buildMoustache } from './faceMouth';
import { createFaceSurface } from './faceSurface';
import { barGeometry, PartBuilder, type RigMaterials } from './rigParts';

/** How far a sculpted head rides above where a round head would, to clear its chin off the chest. */
export const SCULPTED_HEAD_LIFT = 0.55;

const HUNDREDTH = 0.01;
const HALF = 0.5;
/** The plain cap, in head radii: how far past the skull it sits, how tall, and how it lies. */
const CAP_GROWTH = 0.03;
const CAP_HEIGHT = 0.48;
const CAP_SEGMENTS = 28;
const CAP_SEAT = 0.38;
const CAP_TOP_SHARE = 0.8;
const CAP_TILT = -0.12;
const CAP_DEPTH_STRETCH = 1.3;
const CAP_CREASE_SHADE = 0.72;
const CAP_CREASE_LENGTH = 1.1;
const CAP_CREASE_RADIUS = 0.018;

/** The geometry of one face at unit radius, gathered step by step. */
interface UnitHead {
  lit: THREE.BufferGeometry[];
  marks: THREE.BufferGeometry | null;
  /** What is left to build, first thing first. */
  steps: Array<() => void>;
}

const unitHeads = new WeakMap<FaceSculpt, UnitHead>();

/** The steps a face's geometry takes, each short enough to run between other work. */
function stepsOf(head: UnitHead, face: FaceSculpt, palette: FighterPalette): Array<() => void> {
  const surface = createFaceSurface(face);
  const shell = startShell();
  const columnSteps = Math.ceil(SHELL_POINT_COLUMNS / SHELL_COLUMNS_PER_STEP);
  const keep = (geometry: THREE.BufferGeometry | null): void => {
    if (geometry !== null) head.lit.push(geometry);
  };
  return [
    ...Array.from({ length: columnSteps }, () => () => {
      buildShellColumns(shell, surface, face, palette);
    }),
    () => keep(finishShell(shell, surface)),
    () => keep(buildHair(surface, face, palette)),
    () => keep(buildBeard(surface, face, palette)),
    () => {
      keep(buildEars(surface, face, palette));
      keep(buildMoustache(surface, face, palette));
    },
    () => {
      head.marks = buildFaceMarks(surface, face, palette);
    },
  ];
}

/** A face's head, begun if it was not yet. */
function unitHeadOf(face: FaceSculpt, palette: FighterPalette): UnitHead {
  const known = unitHeads.get(face);
  if (known !== undefined) return known;
  const head: UnitHead = { lit: [], marks: null, steps: [] };
  head.steps = stepsOf(head, face, palette);
  unitHeads.set(face, head);
  return head;
}

/** Runs one step of a face's head that is not done yet; returns false when none are left. */
export function buildNextHeadStep(face: FaceSculpt, palette: FighterPalette): boolean {
  const next = unitHeadOf(face, palette).steps.shift();
  next?.();
  return next !== undefined;
}

/** Runs whatever is left of a face's head. */
function finishedHead(face: FaceSculpt, palette: FighterPalette): UnitHead {
  while (buildNextHeadStep(face, palette));
  return unitHeadOf(face, palette);
}

/** Adds the plain cap, sitting on the skull: one colour with a crease on top, no text or symbol. */
function addFittedCap(part: PartBuilder, face: FaceSculpt, radius: number, color: number): void {
  const { skull } = face;
  const width = (skull.width * HUNDREDTH + CAP_GROWTH) * radius;
  const height = CAP_HEIGHT * radius;
  const y = (skull.rise * HUNDREDTH + skull.height * HUNDREDTH * CAP_SEAT) * radius + height * HALF;
  const tilt = [CAP_TILT, 0, 0] as const;
  const z = -skull.back * HUNDREDTH * radius;
  const shape = (): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(width * CAP_TOP_SHARE, width, height, CAP_SEGMENTS);
  part.solid(shape, color, {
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
  const unit = finishedHead(face, palette);
  const part = new PartBuilder();
  if (visual.worn.includes('plainCap')) addFittedCap(part, face, radius, palette.accent);
  for (const geometry of unit.lit) part.prepared(geometry.clone().scale(radius, radius, radius));
  if (unit.marks !== null) part.preparedFeature(unit.marks.clone().scale(radius, radius, radius));
  return part.build(materials);
}
