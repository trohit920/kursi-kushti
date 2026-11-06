/**
 * Builds a chunky toy-like fighter from primitives as a joint hierarchy and applies joint angles
 * to it. The model faces local +Z, with its feet at the root's origin; its look comes entirely
 * from a plain FighterVisual, so a glTF rig could replace this behind the same interface.
 */

import * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import { type JointAngles, pelvisHeight } from './poses';
import { buildHead } from './rigHead';
import {
  CAP_SEGMENTS,
  createMaterials,
  OUTLINE_THICKNESS,
  outlinedCapsule,
  outlinedSphere,
  RADIAL_SEGMENTS,
  type RigMaterials,
} from './rigParts';
import { createToonGradient, disposeTree } from './toon';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';

const HALF = 0.5;
const THIGH_SHARE = 0.48;
const SHIN_SHARE = 0.52;
const UPPER_ARM_SHARE = 0.47;
const FOREARM_SHARE = 0.53;
const FLAT_CLEARANCE = 0.26;

const BASE_HEAD_RADIUS = 0.46;
const PERCENT = 100;
const NECK_OVERLAP = 0.07;
const TORSO_DEPTH_SCALE = 0.82;
const HIP_SPREAD_SHARE = 0.27;
const SHOULDER_DROP = 0.1;
const FIST_RADIUS_SCALE = 1.5;
const FOOT_LENGTH_SCALE = 2.2;
const FOOT_HEIGHT_SCALE = 1.2;
const FOOT_WIDTH_SCALE = 1.35;
const FOOT_FORWARD = 0.08;
const TORUS_RADIAL_SEGMENTS = 10;
const TORUS_TUBULAR_SEGMENTS = 22;
const HIPS_RADIUS_SHARE = 0.46;
const HIPS_HEIGHT_SCALE = 0.72;
const CHEST_STRIP_WIDTH = 0.34;
const CHEST_STRIP_DEPTH = 0.86;
const CHEST_STRIP_HEIGHT = 0.78;
const CHEST_STRIP_RISE = 0.1;
const VEST_BUTTON_COUNT = 3;
const VEST_BUTTON_RADIUS = 0.024;
const VEST_BUTTON_SPACING = 0.13;
const VEST_BUTTON_OFFSET = 0.13;
const BELT_HEIGHT_SHARE = 0.16;
const BELT_RADIUS_SCALE = 1.03;
const COLLAR_RADIUS = 0.17;
const COLLAR_TUBE = 0.05;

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
  applyPose(pose: JointAngles): void;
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
}

/** Builds an arm hanging from the shoulder, with a big fist on the end. */
function buildArm(visual: FighterVisual, materials: RigMaterials): ArmJoints {
  const length = visual.armLength / UNITS;
  const radius = visual.limbRadius / UNITS;
  const upper = length * UPPER_ARM_SHARE;
  const fore = length * FOREARM_SHARE;
  const shoulder = new THREE.Group();
  const upperMesh = outlinedCapsule(radius, upper, materials, materials.shirt);
  upperMesh.position.y = -upper * HALF;
  shoulder.add(upperMesh);
  const elbow = new THREE.Group();
  elbow.position.y = -upper;
  shoulder.add(elbow);
  const foreMesh = outlinedCapsule(radius, fore, materials, materials.shirt);
  foreMesh.position.y = -fore * HALF;
  elbow.add(foreMesh);
  const fist = outlinedSphere(radius * FIST_RADIUS_SCALE, materials, materials.skin);
  fist.position.y = -fore;
  elbow.add(fist);
  return { shoulder, elbow };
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
  const hip = new THREE.Group();
  const thighMesh = outlinedCapsule(radius, thigh, materials, materials.trousers);
  thighMesh.position.y = -thigh * HALF;
  hip.add(thighMesh);
  const knee = new THREE.Group();
  knee.position.y = -thigh;
  hip.add(knee);
  const shinMesh = outlinedCapsule(radius, shin, materials, materials.trousers);
  shinMesh.position.y = -shin * HALF;
  knee.add(shinMesh);
  const foot = outlinedSphere(radius, materials, materials.shoes);
  foot.scale.set(FOOT_WIDTH_SCALE, FOOT_HEIGHT_SCALE, FOOT_LENGTH_SCALE);
  foot.position.set(0, -shin, FOOT_FORWARD);
  knee.add(foot);
  return { hip, knee };
}

/** Builds the torso: waistcoat body, shirt front, buttons and belt, rising from the pelvis. */
function buildTorso(visual: FighterVisual, materials: RigMaterials): THREE.Group {
  const torso = new THREE.Group();
  const width = visual.torsoWidth / UNITS;
  const height = visual.torsoHeight / UNITS;
  const radius = width * HALF;
  const straight = Math.max(0, height - width);
  const vest = outlinedCapsule(radius, straight, materials, materials.vest);
  vest.position.y = height * HALF;
  vest.scale.z = TORSO_DEPTH_SCALE;
  torso.add(vest);

  const strip = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, straight, CAP_SEGMENTS, RADIAL_SEGMENTS),
    materials.shirt,
  );
  strip.scale.set(CHEST_STRIP_WIDTH, CHEST_STRIP_HEIGHT, CHEST_STRIP_DEPTH);
  strip.position.set(
    0,
    height * (HALF + CHEST_STRIP_RISE),
    radius * TORSO_DEPTH_SCALE * HALF * HALF,
  );
  torso.add(strip);

  for (let i = 0; i < VEST_BUTTON_COUNT; i++) {
    const button = new THREE.Mesh(
      new THREE.SphereGeometry(VEST_BUTTON_RADIUS, RADIAL_SEGMENTS, RADIAL_SEGMENTS),
      materials.feature,
    );
    button.position.set(
      0,
      height * HALF + VEST_BUTTON_OFFSET - i * VEST_BUTTON_SPACING,
      radius * TORSO_DEPTH_SCALE,
    );
    torso.add(button);
  }

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(
      radius * BELT_RADIUS_SCALE,
      radius * BELT_RADIUS_SCALE,
      height * BELT_HEIGHT_SHARE,
      RADIAL_SEGMENTS,
    ),
    materials.shoes,
  );
  belt.scale.z = TORSO_DEPTH_SCALE;
  belt.position.y = height * BELT_HEIGHT_SHARE * HALF;
  torso.add(belt);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(
      COLLAR_RADIUS,
      COLLAR_TUBE,
      TORUS_RADIAL_SEGMENTS,
      TORUS_TUBULAR_SEGMENTS,
    ),
    materials.shirt,
  );
  collar.rotation.x = Math.PI * HALF;
  collar.position.y = height;
  torso.add(collar);
  return torso;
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

  const hips = outlinedCapsule(
    (visual.torsoWidth / UNITS) * HIPS_RADIUS_SHARE,
    0,
    materials,
    materials.trousers,
  );
  hips.scale.y = HIPS_HEIGHT_SCALE;
  hips.scale.z = TORSO_DEPTH_SCALE;
  pelvis.add(hips);

  const spine = new THREE.Group();
  pelvis.add(spine);
  spine.add(buildTorso(visual, materials));

  const head = buildHead(visual, headRadius, materials);
  head.position.y = height + headRadius - NECK_OVERLAP;
  spine.add(head);

  const leftArm = buildArm(visual, materials);
  const rightArm = buildArm(visual, materials);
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
  const shell = new THREE.MeshBasicMaterial({
    color: SHIELD_COLOR,
    transparent: true,
    opacity: SHIELD_SHELL_OPACITY,
    depthWrite: false,
  });
  const wire = new THREE.MeshBasicMaterial({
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

/** Builds a fighter rig from its visual. */
export function createRig(visual: FighterVisual): FighterRig {
  const gradient = createToonGradient();
  const materials = createMaterials(visual, gradient);
  const { root, pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg } = buildSkeleton(
    visual,
    materials,
  );
  const thigh = (visual.legLength / UNITS) * THIGH_SHARE;
  const shin = (visual.legLength / UNITS) * SHIN_SHARE;
  const soleHeight = (visual.limbRadius / UNITS) * FOOT_HEIGHT_SCALE + OUTLINE_THICKNESS;
  const shield = buildShield();
  root.add(shield.group);
  const toonMaterials = [
    materials.skin,
    materials.hair,
    materials.shirt,
    materials.vest,
    materials.trousers,
    materials.shoes,
  ];

  return {
    root,
    applyPose(pose: JointAngles): void {
      const standing = pelvisHeight(pose, thigh, shin, FLAT_CLEARANCE) + soleHeight;
      pelvis.position.y = standing;
      pelvis.rotation.x = pose.bodyPitch;
      spine.rotation.set(pose.spineBend, pose.torsoTwist, 0);
      head.rotation.set(pose.headPitch, -pose.torsoTwist, pose.headRoll);
      setShoulder(leftArm.shoulder, pose.leftShoulder, pose.leftArmSpread, 1);
      setShoulder(rightArm.shoulder, pose.rightShoulder, pose.rightArmSpread, -1);
      leftArm.elbow.rotation.x = -pose.leftElbow;
      rightArm.elbow.rotation.x = -pose.rightElbow;
      leftLeg.hip.rotation.x = -pose.leftHip;
      rightLeg.hip.rotation.x = -pose.rightHip;
      leftLeg.knee.rotation.x = pose.leftKnee;
      rightLeg.knee.rotation.x = pose.rightKnee;
    },
    setFlash(strength: number): void {
      for (const material of toonMaterials) material.emissiveIntensity = strength;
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
      gradient.dispose();
    },
  };
}
