/**
 * A chunky toy-like fighter whose joints follow animation frames. The model faces local +Z, with its
 * feet at the root's origin; its look comes entirely from a plain FighterVisual, so a glTF rig could
 * replace this behind the same interface. Each rigid body part merges into a few meshes;
 * tests/render/rig.test.ts holds every fighter to a draw-call budget.
 */

import type * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import type { AnimationFrame } from './animations';
import { buildCostume } from './costumes';
import { disposeTree } from './materials';
import { type JointAngles, pelvisHeight } from './poses';
import { createMaterials } from './rigParts';
import { buildShield, showShield } from './rigShield';
import {
  buildSkeleton,
  FOOT_HEIGHT_SCALE,
  SHIN_SHARE,
  type Skeleton,
  silhouetteBones,
  THIGH_SHARE,
} from './rigSkeleton';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';
import { drawWithFigures, type SilhouetteBone, tagAsFighter } from './xray';

const FLAT_CLEARANCE = 0.26;

/** A renderable fighter whose joints follow a pose. */
export interface FighterRig {
  root: THREE.Group;
  /** The joint at the right fist; whatever is added here follows the arm and bends nothing. */
  rightHand: THREE.Group;
  /** Low-cost shapes of the body, for drawing a hidden fighter's silhouette. */
  silhouette: readonly SilhouetteBone[];
  /** Applies a whole frame: joints, squash and stretch, cape, stack and props. */
  applyFrame(frame: AnimationFrame, clockTicks: number): void;
  /** Lights the whole body by a strength in 0..1, to show a hit landing. */
  setFlash(strength: number): void;
  /** Shows the Firewall Patch bubble: 0 hides it, 1 is a full shield. Tick animates its shimmer. */
  setShield(fraction: number, tick: number): void;
  dispose(): void;
}

/** Sets a shoulder joint: spread first, then swing. Side +1 is the fighter's left (+X). */
function setShoulder(joint: THREE.Group, swing: number, spread: number, side: 1 | -1): void {
  joint.rotation.set(-swing, 0, side * spread);
}

/** Sets a leg's hip joint: spread first, then swing. Side +1 is the fighter's left (+X). */
function setHip(joint: THREE.Group, swing: number, spread: number, side: 1 | -1): void {
  joint.rotation.set(-swing, 0, side * spread);
}

/** Makes the function that puts a skeleton into a pose, standing on its feet. */
function poseApplier(visual: FighterVisual, skeleton: Skeleton): (pose: JointAngles) => void {
  const { pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg } = skeleton;
  const thigh = (visual.legLength / UNITS) * THIGH_SHARE;
  const shin = (visual.legLength / UNITS) * SHIN_SHARE;
  const soleHeight = (visual.limbRadius / UNITS) * FOOT_HEIGHT_SCALE;
  return (pose) => {
    pelvis.position.y = pelvisHeight(pose, thigh, shin, FLAT_CLEARANCE) + soleHeight;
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
}

/** Builds a fighter rig from its visual. */
export function createRig(visual: FighterVisual): FighterRig {
  const materials = createMaterials(visual.palette.skin);
  const skeleton = buildSkeleton(visual, materials);
  const { root, spine, rightArm } = skeleton;
  const applyPose = poseApplier(visual, skeleton);
  const shield = buildShield();
  root.add(shield.group);
  const costume = buildCostume(visual, { root, spine, rightHand: rightArm.hand }, materials);
  const litMaterials = [materials.body, materials.cloth];
  for (const material of [...litMaterials, materials.features]) tagAsFighter(material);
  drawWithFigures(root);
  return {
    root,
    rightHand: rightArm.hand,
    silhouette: silhouetteBones(visual, skeleton),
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
      showShield(shield, fraction, tick);
    },
    dispose(): void {
      disposeTree(root);
    },
  };
}
