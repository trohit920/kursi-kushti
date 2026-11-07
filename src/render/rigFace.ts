/**
 * Assembles a sculpted caricature head from a fighter's face data: shell, nose, ears, neck, moustache
 * and drawn marks, merged into one rigid part like any other head. Geometry is built once per face in
 * head radii and copied at the fighter's size, so choosing a fighter again costs almost nothing.
 */

import type * as THREE from 'three';
import type { FaceSculpt } from '../core/faceTypes';
import type { FighterPalette } from '../core/types';
import { buildFaceMarks } from './faceFeatures';
import { buildBeard, buildHair } from './faceHair';
import { buildEars, buildShell } from './faceMesh';
import { buildMoustache } from './faceMouth';
import { createFaceSurface } from './faceSurface';
import { PartBuilder, type RigMaterials } from './rigParts';

/** How far a sculpted head rides above where a round head would, to clear its chin off the chest. */
export const SCULPTED_HEAD_LIFT = 0.2;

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
    buildBeard(surface, face, palette.hair),
    buildMoustache(surface, face, palette),
  ].filter((geometry) => geometry !== null);
  const lit = [
    buildShell(surface, face, palette),
    buildEars(surface, face, palette),
    buildHair(surface, face, palette.hair),
    ...optional,
  ];
  const head = { lit, marks: buildFaceMarks(surface, face, palette) };
  unitHeads.set(face, head);
  return head;
}

/** Builds a sculpted head as one merged part, with the head's centre at the group's origin. */
export function buildSculptedHead(
  face: FaceSculpt,
  palette: FighterPalette,
  radius: number,
  materials: RigMaterials,
): THREE.Group {
  const unit = unitHeadOf(face, palette);
  const part = new PartBuilder();
  for (const geometry of unit.lit) part.prepared(geometry.clone().scale(radius, radius, radius));
  part.preparedFeature(unit.marks.clone().scale(radius, radius, radius));
  return part.build(materials);
}
