/**
 * Builds a fighter's oversized head: skull, hair, ears, simple eyes, brows, nose, mouth, and the
 * moustache or spectacles a visual asks for. Features sit on the head sphere by yaw and pitch.
 */

import * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import {
  featureBar,
  OUTLINE_THICKNESS,
  outlinedSphere,
  RADIAL_SEGMENTS,
  type RigMaterials,
  SPHERE_HEIGHT_SEGMENTS,
  SPHERE_WIDTH_SEGMENTS,
} from './rigParts';
import { outlinedMesh } from './toon';

/** Face layout in units of head radius; yaw is about the vertical axis from the head's front. */
const EYE_YAW = 0.36;
const EYE_PITCH = 0.1;
const EYE_RADIUS = 0.2;
const EYE_FLATTEN = 0.55;
const PUPIL_RADIUS = 0.105;
const PUPIL_FORWARD = 0.13;
const BROW_LENGTH = 0.34;
const BROW_RADIUS = 0.055;
const BROW_YAW = 0.36;
const BROW_PITCH = 0.42;
const BROW_TILT = 0.34;
const NOSE_RADIUS = 0.16;
const NOSE_PITCH = -0.14;
const MOUTH_PITCH = -0.55;
const MOUTH_LENGTH = 0.3;
const MOUTH_RADIUS = 0.05;
const MOUSTACHE_LENGTH = 0.38;
const MOUSTACHE_RADIUS = 0.085;
const MOUSTACHE_YAW = 0.25;
const MOUSTACHE_PITCH = -0.33;
const MOUSTACHE_DROOP = 0.45;
const EAR_YAW = 1.5;
const EAR_RADIUS = 0.2;
const HAIR_CAP_SHARE = 0.52;
const HAIR_GROWTH = 1.04;
const HAIR_TILT = -0.42;
const SPECTACLE_RADIUS = 0.25;
const SPECTACLE_TUBE = 0.04;
const SPECTACLE_FORWARD = 1.1;
const SPECTACLE_BRIDGE_LENGTH = 0.2;

const TORUS_RADIAL_SEGMENTS = 10;
const TORUS_TUBULAR_SEGMENTS = 22;
const HALF = 0.5;

/** Point on a sphere's surface from yaw and pitch angles off its front. */
function onSphere(radius: number, yaw: number, pitch: number): THREE.Vector3 {
  return new THREE.Vector3(
    radius * Math.sin(yaw) * Math.cos(pitch),
    radius * Math.sin(pitch),
    radius * Math.cos(yaw) * Math.cos(pitch),
  );
}

/** Adds one eye with its pupil and brow; returns the eye so a lens can sit over it. */
function addEye(
  head: THREE.Group,
  radius: number,
  side: 1 | -1,
  materials: RigMaterials,
): THREE.Mesh {
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(EYE_RADIUS * radius, RADIAL_SEGMENTS, RADIAL_SEGMENTS),
    materials.eyeWhite,
  );
  eye.position.copy(onSphere(radius * (1 - EYE_RADIUS * EYE_FLATTEN), side * EYE_YAW, EYE_PITCH));
  head.add(eye);

  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(PUPIL_RADIUS * radius, RADIAL_SEGMENTS, RADIAL_SEGMENTS),
    materials.feature,
  );
  pupil.position.copy(eye.position);
  pupil.position.z += PUPIL_FORWARD * radius;
  head.add(pupil);

  const brow = featureBar(BROW_LENGTH * radius, BROW_RADIUS * radius, materials.feature);
  brow.position.copy(onSphere(radius, side * BROW_YAW, BROW_PITCH));
  brow.rotation.y = side * BROW_YAW;
  brow.rotation.z = Math.PI * HALF - side * BROW_TILT;
  head.add(brow);
  return eye;
}

/** Adds a spectacle lens over an eye. */
function addLens(
  head: THREE.Group,
  eye: THREE.Mesh,
  radius: number,
  side: 1 | -1,
  materials: RigMaterials,
): void {
  const lens = new THREE.Mesh(
    new THREE.TorusGeometry(
      SPECTACLE_RADIUS * radius,
      SPECTACLE_TUBE * radius,
      TORUS_RADIAL_SEGMENTS,
      TORUS_TUBULAR_SEGMENTS,
    ),
    materials.spectacles,
  );
  lens.position.copy(eye.position).multiplyScalar(SPECTACLE_FORWARD);
  lens.rotation.y = side * EYE_YAW;
  head.add(lens);
}

/** Adds one side of a moustache. */
function addMoustacheHalf(
  head: THREE.Group,
  radius: number,
  side: 1 | -1,
  materials: RigMaterials,
): void {
  const half = featureBar(MOUSTACHE_LENGTH * radius, MOUSTACHE_RADIUS * radius, materials.feature);
  half.position.copy(onSphere(radius, side * MOUSTACHE_YAW, MOUSTACHE_PITCH));
  half.rotation.y = side * MOUSTACHE_YAW;
  half.rotation.z = Math.PI * HALF + side * MOUSTACHE_DROOP;
  head.add(half);
}

/** Builds the head with hair, ears, nose, mouth and the paired facial features. */
export function buildHead(
  visual: FighterVisual,
  radius: number,
  materials: RigMaterials,
): THREE.Group {
  const head = new THREE.Group();
  head.add(outlinedSphere(radius, materials, materials.skin));

  const hair = outlinedMesh(
    (extra) =>
      new THREE.SphereGeometry(
        radius * HAIR_GROWTH + extra,
        SPHERE_WIDTH_SEGMENTS,
        SPHERE_HEIGHT_SEGMENTS,
        0,
        Math.PI * 2,
        0,
        Math.PI * HAIR_CAP_SHARE,
      ),
    materials.hair,
    materials.outline,
    OUTLINE_THICKNESS,
  );
  hair.rotation.x = HAIR_TILT;
  head.add(hair);

  for (const side of [1, -1] as const) {
    const ear = outlinedSphere(EAR_RADIUS * radius, materials, materials.skin);
    ear.position.copy(onSphere(radius, side * EAR_YAW, 0));
    head.add(ear);
    const eye = addEye(head, radius, side, materials);
    if (visual.spectacles) addLens(head, eye, radius, side, materials);
    if (visual.moustache) addMoustacheHalf(head, radius, side, materials);
  }

  const nose = outlinedSphere(NOSE_RADIUS * radius, materials, materials.skin);
  nose.position.copy(onSphere(radius, 0, NOSE_PITCH));
  head.add(nose);

  if (visual.spectacles) {
    const bridge = featureBar(
      SPECTACLE_BRIDGE_LENGTH * radius,
      SPECTACLE_TUBE * radius,
      materials.spectacles,
    );
    bridge.position.copy(onSphere(radius * SPECTACLE_FORWARD, 0, EYE_PITCH));
    head.add(bridge);
  }

  const mouth = featureBar(MOUTH_LENGTH * radius, MOUTH_RADIUS * radius, materials.mouth);
  mouth.position.copy(onSphere(radius, 0, MOUTH_PITCH));
  head.add(mouth);
  return head;
}
