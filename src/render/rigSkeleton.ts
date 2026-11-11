/**
 * Builds a fighter's body from its visual as a hierarchy of joints: arms, legs, torso and head, with
 * its feet at the root. It also gives the few rough ellipsoids that stand in for the body in a hidden
 * fighter's silhouette. Moving the joints is the rig's job.
 */

import * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import { addLaptop, addTorsoWear, bodySizeOf } from './costumes';
import { addHem, placketStations, torsoFlatten } from './garments';
import { SCULPTED_HEAD_LIFT } from './rigFace';
import { buildHead } from './rigHead';
import {
  capsuleOf,
  DARK_FEATURE_COLOR,
  PartBuilder,
  type RigMaterials,
  sphereOf,
  taperOf,
} from './rigParts';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';
import type { SilhouetteBone } from './xray';

const HALF = 0.5;
export const THIGH_SHARE = 0.48;
export const SHIN_SHARE = 0.52;
const UPPER_ARM_SHARE = 0.47;
const FOREARM_SHARE = 0.53;

export const BASE_HEAD_RADIUS = 0.46;
export const PERCENT = 100;
export const NECK_OVERLAP = 0.07;
const NECK_RADIUS_SHARE = 0.34;
const TORSO_DEPTH_SCALE = 0.82;
const HIP_SPREAD_SHARE = 0.27;
const SHOULDER_DROP = 0.1;
const FIST_RADIUS_SCALE = 1.5;
/** A hand in proportion to a natural-sized sculpted head, rather than a toy's big fist. */
const SCULPTED_FIST_SCALE = 1.25;
/** A half sleeve is cut wide over the upper arm, and the bare forearm shows below it. */
const HALF_SLEEVE_SCALE = 1.28;
/** A salwar stays loose down the thigh and narrows a little to the ankle. */
const BAGGY_THIGH_SCALE = 1.6;
const BAGGY_SHIN_SCALE = 1.34;
const DELTOID_SCALE = 1.42;
const FOOT_LENGTH_SCALE = 2.2;
export const FOOT_HEIGHT_SCALE = 1.2;
const FOOT_WIDTH_SCALE = 1.35;
const FOOT_FORWARD = 0.08;
const HIPS_RADIUS_SHARE = 0.46;
const HIPS_HEIGHT_SCALE = 0.72;
const CHEST_STRIP_WIDTH = 0.34;
const CHEST_STRIP_DEPTH = 0.86;
const CHEST_STRIP_HEIGHT = 0.78;
const CHEST_STRIP_RISE = 0.1;
const VEST_BUTTON_RADIUS = 0.024;
/** A plain shirt front: a slightly darker strip down the middle, carrying its buttons. */
const PLACKET_WIDTH = 0.1;
const PLACKET_SEGMENT = 0.15;
const PLACKET_THICK = 0.02;
const PLACKET_SHADE = 0.84;
const BELT_HEIGHT_SHARE = 0.16;
const BELT_RADIUS_SCALE = 1.03;
const COLLAR_RADIUS = 0.17;
const COLLAR_TUBE = 0.05;
/** The upright band collar of a closed jacket. */
const BAND_TOP_RADIUS = 0.2;
const BAND_BOTTOM_RADIUS = 0.24;
const BAND_HEIGHT = 0.12;
const BAND_SINK = 0.03;
const TORUS_RADIAL_SEGMENTS = 8;
const TORUS_TUBULAR_SEGMENTS = 16;

/** A sculpted head's neck, in head radii. */
const SCULPTED_NECK_RADIUS = 0.42;
const SCULPTED_NECK_LENGTH = 1.1;
const SCULPTED_NECK_FORWARD = -0.14;

const SILHOUETTE_LIMB_FATTEN = 1.15;
const SILHOUETTE_HEAD_FATTEN = 1.08;
/** A sculpted head's centre sits at the eyes, so its ellipsoid is taller and sits a little lower. */
const SCULPTED_BONE_DROP = 0.05;
const SCULPTED_BONE_TALL = 1.28;

/** Joints of one arm. */
interface ArmJoints {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  /** Where the fist is; a held prop rides here. */
  hand: THREE.Group;
}

/** Radii and colours of an arm's cover, from the style of sleeve. */
interface SleeveCut {
  radius: number;
  color: number;
  foreRadius: number;
  foreColor: number;
}

/** Works out how an arm is covered, from the style of sleeve. */
function sleeveOf(visual: FighterVisual): SleeveCut {
  const radius = visual.limbRadius / UNITS;
  const { skin, shirt } = visual.palette;
  switch (visual.sleeves) {
    case 'none':
      return { radius, color: skin, foreRadius: radius, foreColor: skin };
    case 'half':
      return {
        radius: radius * HALF_SLEEVE_SCALE,
        color: shirt,
        foreRadius: radius,
        foreColor: skin,
      };
    case 'fitted':
      return { radius, color: shirt, foreRadius: radius, foreColor: shirt };
  }
}

/** Builds an arm hanging from the shoulder, with a big fist on the end. */
function buildArm(
  visual: FighterVisual,
  materials: RigMaterials,
  carriesLaptop: boolean,
): ArmJoints {
  const length = visual.armLength / UNITS;
  const limb = visual.limbRadius / UNITS;
  const sleeve = sleeveOf(visual);
  const upper = length * UPPER_ARM_SHARE;
  const fore = length * FOREARM_SHARE;
  const fistScale = visual.face === undefined ? FIST_RADIUS_SCALE : SCULPTED_FIST_SCALE;
  const shoulder = new THREE.Group();
  const upperPart = new PartBuilder().solid(capsuleOf(sleeve.radius, upper), sleeve.color, {
    position: [0, -upper * HALF, 0],
  });
  if (visual.sleeves === 'none') {
    upperPart.solid(sphereOf(limb * DELTOID_SCALE), visual.palette.skin);
  }
  shoulder.add(upperPart.build(materials));
  const elbow = new THREE.Group();
  elbow.position.y = -upper;
  shoulder.add(elbow);
  const forePart = new PartBuilder()
    .solid(capsuleOf(sleeve.foreRadius, fore), sleeve.foreColor, {
      position: [0, -fore * HALF, 0],
    })
    .solid(sphereOf(limb * fistScale), visual.palette.skin, { position: [0, -fore, 0] });
  if (carriesLaptop) addLaptop(forePart, -fore);
  elbow.add(forePart.build(materials));
  const hand = new THREE.Group();
  hand.position.y = -fore;
  elbow.add(hand);
  return { shoulder, elbow, hand };
}

/** Joints of one leg. */
interface LegJoints {
  hip: THREE.Group;
  knee: THREE.Group;
}

/** Builds a leg hanging from the hip, with a chunky foot. */
function buildLeg(visual: FighterVisual, materials: RigMaterials): LegJoints {
  const length = visual.legLength / UNITS;
  const radius = visual.limbRadius / UNITS;
  const thigh = length * THIGH_SHARE;
  const shin = length * SHIN_SHARE;
  const { trousers, shoes } = visual.palette;
  const baggy = visual.legCut === 'baggy';
  const thighRadius = baggy ? radius * BAGGY_THIGH_SCALE : radius;
  const shinRadius = baggy ? radius * BAGGY_SHIN_SCALE : radius;
  const hip = new THREE.Group();
  hip.add(
    new PartBuilder()
      .solid(capsuleOf(thighRadius, thigh), trousers, { position: [0, -thigh * HALF, 0] })
      .build(materials),
  );
  const knee = new THREE.Group();
  knee.position.y = -thigh;
  hip.add(knee);
  knee.add(
    new PartBuilder()
      .solid(capsuleOf(shinRadius, shin), trousers, { position: [0, -shin * HALF, 0] })
      .solid(sphereOf(radius), shoes, {
        position: [0, -shin, FOOT_FORWARD],
        scale: [FOOT_WIDTH_SCALE, FOOT_HEIGHT_SCALE, FOOT_LENGTH_SCALE],
        finish: 'leather',
      })
      .build(materials),
  );
  return { hip, knee };
}

/** Adds the vest over the torso, or the bare chest under a sleeveless top. */
function addTorsoBody(part: PartBuilder, visual: FighterVisual): void {
  const { palette } = visual;
  const width = visual.torsoWidth / UNITS;
  const height = visual.torsoHeight / UNITS;
  const radius = width * HALF;
  const straight = Math.max(0, height - width);
  const flatten = torsoFlatten(width, height);
  part.solid(capsuleOf(radius, straight), palette.vest, {
    position: [0, height * HALF, 0],
    scale: [1, flatten, TORSO_DEPTH_SCALE],
  });
  const noJacket = palette.vest === palette.shirt;
  const closedJacket = visual.worn.includes('closedJacket');
  if ((!noJacket && !closedJacket) || visual.sleeves === 'none') {
    part.lit(
      capsuleOf(radius, straight)(),
      visual.sleeves === 'none' ? palette.skin : palette.shirt,
      {
        position: [0, height * (HALF + CHEST_STRIP_RISE), radius * TORSO_DEPTH_SCALE * HALF * HALF],
        scale: [CHEST_STRIP_WIDTH, CHEST_STRIP_HEIGHT * flatten, CHEST_STRIP_DEPTH],
      },
    );
  }
  const placketColor = new THREE.Color(palette.shirt).multiplyScalar(PLACKET_SHADE).getHex();
  for (const { y, z } of placketStations(visual)) {
    if (noJacket) {
      part.lit(new THREE.BoxGeometry(PLACKET_WIDTH, PLACKET_SEGMENT, PLACKET_THICK), placketColor, {
        position: [0, y, z],
      });
    }
    part.unlit(sphereOf(VEST_BUTTON_RADIUS)(), DARK_FEATURE_COLOR, {
      position: [0, y, z + PLACKET_THICK * HALF],
    });
  }
}

/** Adds a neck to the torso under a sculpted head, so it stays put while the head turns on it. */
function addSculptedNeck(part: PartBuilder, visual: FighterVisual): void {
  const headRadius = (BASE_HEAD_RADIUS * visual.headScalePct) / PERCENT;
  const length = headRadius * SCULPTED_NECK_LENGTH;
  part.solid(capsuleOf(headRadius * SCULPTED_NECK_RADIUS, length), visual.palette.skin, {
    position: [0, visual.torsoHeight / UNITS + length * HALF, headRadius * SCULPTED_NECK_FORWARD],
  });
}

/** Builds the torso: vest, shirt front, belt, collar and whatever is worn on it. */
function buildTorso(visual: FighterVisual, materials: RigMaterials): THREE.Group {
  const { palette } = visual;
  const height = visual.torsoHeight / UNITS;
  const radius = (visual.torsoWidth / UNITS) * HALF;
  const part = new PartBuilder();
  addTorsoBody(part, visual);
  if (visual.hem === 'none') {
    const beltRadius = radius * BELT_RADIUS_SCALE;
    part.lit(
      new THREE.CylinderGeometry(beltRadius, beltRadius, height * BELT_HEIGHT_SHARE),
      palette.shoes,
      {
        position: [0, height * BELT_HEIGHT_SHARE * HALF, 0],
        scale: [1, 1, TORSO_DEPTH_SCALE],
      },
    );
  }
  if (visual.worn.includes('closedJacket')) {
    part.solid(taperOf(BAND_TOP_RADIUS, BAND_BOTTOM_RADIUS, BAND_HEIGHT), palette.vest, {
      position: [0, height + BAND_HEIGHT * HALF - BAND_SINK, 0],
    });
  } else {
    part.lit(
      new THREE.TorusGeometry(
        COLLAR_RADIUS,
        COLLAR_TUBE,
        TORUS_RADIAL_SEGMENTS,
        TORUS_TUBULAR_SEGMENTS,
      ),
      visual.sleeves === 'none' ? palette.skin : palette.shirt,
      { position: [0, height, 0], rotation: [Math.PI * HALF, 0, 0] },
    );
  }
  if (visual.sleeves === 'none') {
    part.solid(capsuleOf(radius * NECK_RADIUS_SHARE, NECK_OVERLAP), palette.skin, {
      position: [0, height + NECK_OVERLAP, 0],
    });
  }
  if (visual.face !== undefined) addSculptedNeck(part, visual);
  addTorsoWear(part, visual, bodySizeOf(visual));
  return part.build(materials);
}

/** The moving joints of a built fighter. */
export interface Skeleton {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftArm: ArmJoints;
  rightArm: ArmJoints;
  leftLeg: LegJoints;
  rightLeg: LegJoints;
}

/** Assembles the body parts into a joint hierarchy with its feet at the root. */
export function buildSkeleton(visual: FighterVisual, materials: RigMaterials): Skeleton {
  const height = visual.torsoHeight / UNITS;
  const halfWidth = (visual.torsoWidth / UNITS) * HALF;
  const headRadius = (BASE_HEAD_RADIUS * visual.headScalePct) / PERCENT;

  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  root.add(pelvis);

  const hipRadius = (visual.torsoWidth / UNITS) * HIPS_RADIUS_SHARE;
  const hips = new PartBuilder().solid(capsuleOf(hipRadius, 0), visual.palette.trousers, {
    scale: [1, HIPS_HEIGHT_SCALE, TORSO_DEPTH_SCALE],
  });
  addHem(hips, visual, hipRadius, visual.legLength / UNITS);
  pelvis.add(hips.build(materials));

  const spine = new THREE.Group();
  pelvis.add(spine);
  spine.add(buildTorso(visual, materials));

  const head = buildHead(visual, headRadius, materials);
  const lift = visual.face === undefined ? 0 : SCULPTED_HEAD_LIFT * headRadius;
  head.position.y = height + headRadius - NECK_OVERLAP + lift;
  spine.add(head);

  const leftArm = buildArm(visual, materials, visual.worn.includes('laptop'));
  const rightArm = buildArm(visual, materials, false);
  const shoulderY = height - SHOULDER_DROP;
  leftArm.shoulder.position.set(halfWidth, shoulderY, 0);
  rightArm.shoulder.position.set(-halfWidth, shoulderY, 0);
  spine.add(leftArm.shoulder, rightArm.shoulder);

  const leftLeg = buildLeg(visual, materials);
  const rightLeg = buildLeg(visual, materials);
  const hipX = (visual.torsoWidth / UNITS) * HIP_SPREAD_SHARE;
  leftLeg.hip.position.x = hipX;
  rightLeg.hip.position.x = -hipX;
  pelvis.add(leftLeg.hip, rightLeg.hip);
  return { root, pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg };
}

/** One capsule's worth of a limb as an ellipsoid, hanging from a joint by its length. */
function limbBone(joint: THREE.Object3D, length: number, radius: number): SilhouetteBone {
  const fat = radius * SILHOUETTE_LIMB_FATTEN;
  return { joint, center: [0, -length * HALF, 0], radii: [fat, length * HALF + radius, fat] };
}

/** The head's ellipsoid: a sphere for a plain head, and hair to chin for a sculpted one. */
function headBone(visual: FighterVisual, head: THREE.Group, size: number): SilhouetteBone {
  if (visual.face === undefined) {
    return { joint: head, center: [0, 0, 0], radii: [size, size, size] };
  }
  return {
    joint: head,
    center: [0, -size * SCULPTED_BONE_DROP, 0],
    radii: [size, size * SCULPTED_BONE_TALL, size],
  };
}

/** Rough ellipsoids for a body: enough to read as the fighter, at a tiny share of its triangles. */
export function silhouetteBones(visual: FighterVisual, skeleton: Skeleton): SilhouetteBone[] {
  const { pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg } = skeleton;
  const limb = visual.limbRadius / UNITS;
  const width = (visual.torsoWidth / UNITS) * HALF;
  const height = visual.torsoHeight / UNITS;
  const headSize = ((BASE_HEAD_RADIUS * visual.headScalePct) / PERCENT) * SILHOUETTE_HEAD_FATTEN;
  const armLength = visual.armLength / UNITS;
  const legLength = visual.legLength / UNITS;
  const bones: SilhouetteBone[] = [
    { joint: spine, center: [0, height * HALF, 0], radii: [width, height * HALF, width] },
    headBone(visual, head, headSize),
    { joint: pelvis, center: [0, 0, 0], radii: [width, width, width * TORSO_DEPTH_SCALE] },
  ];
  for (const arm of [leftArm, rightArm]) {
    bones.push(limbBone(arm.shoulder, armLength * UPPER_ARM_SHARE, limb));
    bones.push(limbBone(arm.elbow, armLength * FOREARM_SHARE, limb));
  }
  for (const leg of [leftLeg, rightLeg]) {
    bones.push(limbBone(leg.hip, legLength * THIGH_SHARE, limb));
    bones.push(limbBone(leg.knee, legLength * SHIN_SHARE, limb));
  }
  return bones;
}
