/**
 * Builds a chunky toy-like fighter from primitives as a joint hierarchy and applies animation frames
 * to it. The model faces local +Z, with its feet at the root's origin; its look comes entirely
 * from a plain FighterVisual, so a glTF rig could replace this behind the same interface. Each rigid
 * body part merges into a few meshes; tests/render/rig.test.ts holds every fighter to a draw-call budget.
 */

import * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import type { AnimationFrame } from './animations';
import { addLaptop, addTorsoWear, bodySizeOf, buildCostume, type Costume } from './costumes';
import { addHem, placketStations, torsoFlatten } from './garments';
import { disposeTree, overlayMaterial } from './materials';
import { type JointAngles, pelvisHeight } from './poses';
import { buildHead } from './rigHead';
import {
  capsuleOf,
  createMaterials,
  DARK_FEATURE_COLOR,
  PartBuilder,
  type RigMaterials,
  sphereOf,
} from './rigParts';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';
import type { SilhouetteBone } from './xray';

const HALF = 0.5;
const THIGH_SHARE = 0.48;
const SHIN_SHARE = 0.52;
const UPPER_ARM_SHARE = 0.47;
const FOREARM_SHARE = 0.53;
const FLAT_CLEARANCE = 0.26;

const BASE_HEAD_RADIUS = 0.46;
const PERCENT = 100;
const NECK_OVERLAP = 0.07;
const NECK_RADIUS_SHARE = 0.34;
const TORSO_DEPTH_SCALE = 0.82;
const HIP_SPREAD_SHARE = 0.27;
const SHOULDER_DROP = 0.1;
const FIST_RADIUS_SCALE = 1.5;
/** A half sleeve is cut wide over the upper arm, and the bare forearm shows below it. */
const HALF_SLEEVE_SCALE = 1.28;
/** A salwar stays loose down the thigh and narrows a little to the ankle. */
const BAGGY_THIGH_SCALE = 1.6;
const BAGGY_SHIN_SCALE = 1.34;
const DELTOID_SCALE = 1.42;
const FOOT_LENGTH_SCALE = 2.2;
const FOOT_HEIGHT_SCALE = 1.2;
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
const TORUS_RADIAL_SEGMENTS = 8;
const TORUS_TUBULAR_SEGMENTS = 16;

const SILHOUETTE_LIMB_FATTEN = 1.15;
const SILHOUETTE_HEAD_FATTEN = 1.08;
/** Figures draw after the set, so what hides one has already tagged its pixels for the silhouette. */
const FIGURE_RENDER_ORDER = 1;

const SHIELD_COLOR = 0x5bc4ff;
const SHIELD_CENTER_Y = 0.95;
const SHIELD_RADIUS = 1.15;
const SHIELD_WIDTH_SCALE = 0.78;
const SHIELD_SEGMENTS = 14;
const SHIELD_ROWS = 10;
const SHIELD_SHELL_OPACITY = 0.14;
const SHIELD_WIRE_OPACITY = 0.3;
const SHIELD_SHIMMER_RATE = 0.12;
const SHIELD_SHIMMER_DEPTH = 0.3;
const SHIELD_TURN_RATE = 0.01;

/** A renderable fighter whose joints follow a pose. */
export interface FighterRig {
  root: THREE.Group;
  /** The joint at the right fist; whatever is added here follows the arm and bends nothing. */
  rightHand: THREE.Group;
  /** Low-cost shapes of the body, for drawing a hidden fighter's silhouette. */
  silhouette: readonly SilhouetteBone[];
  /** Tags every pixel this fighter draws, so its own silhouette can skip them. */
  markStencil(reference: number): void;
  /** Applies a whole frame: joints, squash and stretch, cape, stack and props. */
  applyFrame(frame: AnimationFrame, clockTicks: number): void;
  /** Lights the whole body by a strength in 0..1, to show a hit landing. */
  setFlash(strength: number): void;
  /** Shows the Firewall Patch bubble: 0 hides it, 1 is a full shield. Tick animates its shimmer. */
  setShield(fraction: number, tick: number): void;
  dispose(): void;
}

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
    .solid(sphereOf(limb * FIST_RADIUS_SCALE), visual.palette.skin, { position: [0, -fore, 0] });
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
  if (!noJacket || visual.sleeves === 'none') {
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
  if (visual.sleeves === 'none') {
    part.solid(capsuleOf(radius * NECK_RADIUS_SHARE, NECK_OVERLAP), palette.skin, {
      position: [0, height + NECK_OVERLAP, 0],
    });
  }
  addTorsoWear(part, visual, bodySizeOf(visual));
  return part.build(materials);
}

/** Sets a shoulder joint: spread first, then swing. Side +1 is the fighter's left (+X). */
function setShoulder(joint: THREE.Group, swing: number, spread: number, side: 1 | -1): void {
  joint.rotation.set(-swing, 0, side * spread);
}

/** The moving joints of a built fighter. */
interface Skeleton {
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
function buildSkeleton(visual: FighterVisual, materials: RigMaterials): Skeleton {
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
  head.position.y = height + headRadius - NECK_OVERLAP;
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

/** The visible Firewall Patch bubble: a faint shell with a wireframe over it. */
interface ShieldParts {
  group: THREE.Group;
  shell: THREE.MeshBasicMaterial;
  wire: THREE.MeshBasicMaterial;
}

/** Builds the hidden shield bubble around a fighter. */
function buildShield(): ShieldParts {
  const geometry = new THREE.SphereGeometry(SHIELD_RADIUS, SHIELD_SEGMENTS, SHIELD_ROWS);
  const shell = overlayMaterial({
    color: SHIELD_COLOR,
    transparent: true,
    opacity: SHIELD_SHELL_OPACITY,
    depthWrite: false,
  });
  const wire = overlayMaterial({
    color: SHIELD_COLOR,
    transparent: true,
    opacity: SHIELD_WIRE_OPACITY,
    wireframe: true,
    depthWrite: false,
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, shell), new THREE.Mesh(geometry, wire));
  group.scale.x = SHIELD_WIDTH_SCALE;
  group.scale.z = SHIELD_WIDTH_SCALE;
  group.position.y = SHIELD_CENTER_Y;
  group.visible = false;
  return { group, shell, wire };
}

/** One capsule's worth of a limb as an ellipsoid, hanging from a joint by its length. */
function limbBone(joint: THREE.Object3D, length: number, radius: number): SilhouetteBone {
  const fat = radius * SILHOUETTE_LIMB_FATTEN;
  return { joint, center: [0, -length * HALF, 0], radii: [fat, length * HALF + radius, fat] };
}

/** Rough ellipsoids for a body: enough to read as the fighter, at a tiny share of its triangles. */
function silhouetteBones(visual: FighterVisual, skeleton: Skeleton): SilhouetteBone[] {
  const { pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg } = skeleton;
  const limb = visual.limbRadius / UNITS;
  const width = (visual.torsoWidth / UNITS) * HALF;
  const height = visual.torsoHeight / UNITS;
  const headSize = ((BASE_HEAD_RADIUS * visual.headScalePct) / PERCENT) * SILHOUETTE_HEAD_FATTEN;
  const armLength = visual.armLength / UNITS;
  const legLength = visual.legLength / UNITS;
  const bones: SilhouetteBone[] = [
    { joint: spine, center: [0, height * HALF, 0], radii: [width, height * HALF, width] },
    { joint: head, center: [0, 0, 0], radii: [headSize, headSize, headSize] },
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

/** Sets a leg's hip joint: spread first, then swing. Side +1 is the fighter's left (+X). */
function setHip(joint: THREE.Group, swing: number, spread: number, side: 1 | -1): void {
  joint.rotation.set(-swing, 0, side * spread);
}

/** Makes a material write a reference into the stencil buffer wherever it draws. */
function tagWithStencil(material: THREE.Material, reference: number): void {
  material.stencilWrite = true;
  material.stencilRef = reference;
  material.stencilFunc = THREE.AlwaysStencilFunc;
  material.stencilZPass = THREE.ReplaceStencilOp;
}

/** Builds a fighter rig from its visual. */
export function createRig(visual: FighterVisual): FighterRig {
  const materials = createMaterials(visual.palette.skin);
  const skeleton = buildSkeleton(visual, materials);
  const { root, pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg } = skeleton;
  const thigh = (visual.legLength / UNITS) * THIGH_SHARE;
  const shin = (visual.legLength / UNITS) * SHIN_SHARE;
  const soleHeight = (visual.limbRadius / UNITS) * FOOT_HEIGHT_SCALE;
  const shield = buildShield();
  root.add(shield.group);
  const costume: Costume = buildCostume(
    visual,
    { root, spine, rightHand: rightArm.hand },
    materials,
  );
  const litMaterials = [materials.body, materials.cloth];
  const allMaterials = [...litMaterials, materials.features];
  const silhouette = silhouetteBones(visual, skeleton);
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) node.renderOrder = FIGURE_RENDER_ORDER;
  });

  const applyPose = (pose: JointAngles): void => {
    const standing = pelvisHeight(pose, thigh, shin, FLAT_CLEARANCE) + soleHeight;
    pelvis.position.y = standing;
    pelvis.rotation.x = pose.bodyPitch;
    spine.rotation.set(pose.spineBend, pose.torsoTwist, 0);
    head.rotation.set(pose.headPitch, -pose.torsoTwist, pose.headRoll);
    setShoulder(leftArm.shoulder, pose.leftShoulder, pose.leftArmSpread, 1);
    setShoulder(rightArm.shoulder, pose.rightShoulder, pose.rightArmSpread, -1);
    leftArm.elbow.rotation.x = -pose.leftElbow;
    rightArm.elbow.rotation.x = -pose.rightElbow;
    setHip(leftLeg.hip, pose.leftHip, pose.legSpread, 1);
    setHip(rightLeg.hip, pose.rightHip, pose.legSpread, -1);
    leftLeg.knee.rotation.x = pose.leftKnee;
    rightLeg.knee.rotation.x = pose.rightKnee;
  };

  return {
    root,
    rightHand: rightArm.hand,
    silhouette,
    markStencil(reference: number): void {
      for (const material of allMaterials) tagWithStencil(material, reference);
    },
    applyFrame(frame: AnimationFrame, clockTicks: number): void {
      applyPose(frame.pose);
      const width = 1 / Math.sqrt(frame.squash);
      root.scale.set(width, frame.squash, width);
      costume.update(frame, clockTicks);
    },
    setFlash(strength: number): void {
      for (const material of litMaterials) material.emissiveIntensity = strength;
    },
    setShield(fraction: number, tick: number): void {
      shield.group.visible = fraction > 0;
      if (fraction <= 0) return;
      const shimmer = 1 + SHIELD_SHIMMER_DEPTH * Math.sin(tick * SHIELD_SHIMMER_RATE);
      shield.shell.opacity = SHIELD_SHELL_OPACITY * fraction * shimmer;
      shield.wire.opacity = SHIELD_WIRE_OPACITY * fraction * shimmer;
      shield.group.rotation.y = tick * SHIELD_TURN_RATE;
    },
    dispose(): void {
      disposeTree(root);
    },
  };
}
