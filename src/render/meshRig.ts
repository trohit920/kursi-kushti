/**
 * A fighter drawn from its 3D model instead of the built figure, behind the same FighterRig interface.
 * The model is scaled to the built figure's height with extra depth, skinned to bones fitted from its
 * landmarks, and posed from the same joint angles. Its body turns partly toward the viewer, as 2.5D
 * fighters show their figures, while the fight's own facing is untouched.
 */

import * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import type { AnimationFrame } from './animations';
import { type AvatarBones, buildAvatarBones } from './avatarBones';
import type { AvatarEntry } from './avatarCatalog';
import { boundsOf, depthCentreNear, fitToHeight, lyingClearance } from './avatarGeometry';
import type { AvatarAsset } from './avatarLoader';
import {
  type AvatarJoints,
  computeSkinWeights,
  fitJoints,
  INFLUENCES,
  skinSegments,
} from './avatarSkeleton';
import { standingHeight } from './figureHeight';
import { FLASH_COLOR } from './figureMaterial';
import { bodyTurnToViewer } from './headAim';
import { aimHead, applyJointAngles, type PoseJoints } from './jointPose';
import { disposeTree } from './materials';
import {
  ARM_REACH_GAIN,
  LEG_REACH_GAIN,
  limbReach,
  limitForwardTuck,
  raiseGuard,
} from './meshPose';
import { GUARD, type JointAngles, pelvisHeight } from './poses';
import type { FighterRig } from './rig';
import { buildShield, showShield } from './rigShield';
import { drawWithFigures, type SilhouetteBone, tagAsFighter } from './xray';

/** Depth stretch of a model made from one front drawing, which is thin from the side. */
export const AVATAR_DEPTH_SCALE = 1.6;
/** Most the body turns toward the viewer, in radians (about 34 degrees). */
export const AVATAR_BODY_TURN = 0.6;
/** Share of a sculpted head's chin lift a model's head takes; it pivots at the neck, so less is enough. */
const HEAD_LIFT_SHARE = 0.5;
/** Share of the built figure's torso twist a model takes. */
const TWIST_SHARE = 0.4;
/** Reach, as a share of the height, over which the model's depth is sampled around a joint. */
const DEPTH_REACH_SHARE = 0.06;
/** Blend widths, as shares of the height. */
const NECK_BAND_SHARE = 0.03;
const SOFTNESS_SHARE = 0.012;
const ROUGHNESS = 0.72;
const SILHOUETTE_FATTEN = 1.15;
/**
 * Flash brightness per unit of flash strength. The flash glows through the model's own colours, so a
 * hit brightens the figure by about this share of its colour at full strength and keeps its contrast.
 */
export const MESH_FLASH_GAIN = 2;
const HALF = 0.5;

/** Raised when a model cannot be made into a fighter. */
export class AvatarBuildError extends Error {
  constructor(reason: string) {
    super(`The fighter model could not be built: ${reason}.`);
    this.name = 'AvatarBuildError';
  }
}

/** The model's geometry at the fighter's size, with its joints fitted and its vertices weighted. */
function skinnedGeometry(
  asset: AvatarAsset,
  entry: AvatarEntry,
  height: number,
): { geometry: THREE.BufferGeometry; joints: AvatarJoints } {
  const source = asset.geometry;
  const position = source.getAttribute('position');
  if (position === undefined || source.index === null) throw new AvatarBuildError('no geometry');
  const normal = source.getAttribute('normal');
  const fitted = fitToHeight(
    Float32Array.from(position.array),
    normal === undefined ? null : Float32Array.from(normal.array),
    height,
    AVATAR_DEPTH_SCALE,
  );
  const bounds = boundsOf(fitted.positions);
  const reach = height * DEPTH_REACH_SHARE;
  const joints = fitJoints(entry.landmarks, bounds, (x, y) =>
    depthCentreNear(fitted.positions, x, y, reach),
  );
  const skin = computeSkinWeights(fitted.positions, skinSegments(joints, entry.landmarks, height), {
    neckY: joints.neck[1],
    neckBand: height * NECK_BAND_SHARE,
    softness: height * SOFTNESS_SHARE,
    hipCloth: {
      hipY: joints.pelvis[1],
      kneeY: (joints.leftLeg.bend[1] + joints.rightLeg.bend[1]) * HALF,
      centreX: joints.pelvis[0],
      halfWidth: Math.abs(joints.leftLeg.root[0] - joints.rightLeg.root[0]) * HALF,
    },
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(fitted.positions, 3));
  if (fitted.normals !== null) {
    geometry.setAttribute('normal', new THREE.BufferAttribute(fitted.normals, 3));
  }
  const uv = source.getAttribute('uv');
  if (uv !== undefined) geometry.setAttribute('uv', uv.clone());
  geometry.setIndex(source.index.clone());
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin.indices, INFLUENCES));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skin.weights, INFLUENCES));
  return { geometry, joints };
}

/** The model's own material for one rig, lit like a figure and able to flash. */
function rigMaterial(asset: AvatarAsset): THREE.MeshStandardMaterial {
  const material = asset.material.clone();
  material.metalness = 0;
  material.roughness = ROUGHNESS;
  material.metalnessMap = null;
  material.roughnessMap = null;
  material.emissive.setHex(FLASH_COLOR);
  material.emissiveMap = material.map;
  material.emissiveIntensity = 0;
  material.transparent = false;
  material.opacity = 1;
  material.depthWrite = true;
  tagAsFighter(material);
  return material;
}

/** Joints in the order a pose turns them. */
function poseJointsOf({ bones }: AvatarBones): PoseJoints {
  return {
    pelvis: bones.pelvis,
    spine: bones.spine,
    head: bones.head,
    leftArm: { root: bones.leftShoulder, bend: bones.leftElbow },
    rightArm: { root: bones.rightShoulder, bend: bones.rightElbow },
    leftLeg: { root: bones.leftHip, bend: bones.leftKnee },
    rightLeg: { root: bones.rightHip, bend: bones.rightKnee },
  };
}

/** Rough ellipsoids on the bones, for a hidden fighter's silhouette. */
function silhouetteOf(
  rig: AvatarBones,
  joints: AvatarJoints,
  entry: AvatarEntry,
  height: number,
): SilhouetteBone[] {
  const { bones, lengths } = rig;
  const { landmarks } = entry;
  const torso = landmarks.torsoRadius * height * SILHOUETTE_FATTEN;
  const headRadius = Math.abs(joints.leftArm.root[0] - joints.rightArm.root[0]) * HALF;
  const limb = (joint: THREE.Object3D, length: number, radius: number): SilhouetteBone => ({
    joint,
    center: [0, -length * HALF, 0],
    radii: [radius, length * HALF + radius, radius],
  });
  const arm = landmarks.armRadius * height * SILHOUETTE_FATTEN;
  const leg = landmarks.legRadius * height * SILHOUETTE_FATTEN;
  return [
    {
      joint: bones.spine,
      center: [0, lengths.spine * HALF, 0],
      radii: [torso, lengths.spine * HALF, torso],
    },
    {
      joint: bones.head,
      center: [0, lengths.head * HALF, 0],
      radii: [headRadius, lengths.head * HALF + headRadius * HALF, headRadius],
    },
    limb(bones.leftShoulder, lengths.upperArm, arm),
    limb(bones.leftElbow, lengths.forearm, arm),
    limb(bones.rightShoulder, lengths.upperArm, arm),
    limb(bones.rightElbow, lengths.forearm, arm),
    limb(bones.leftHip, lengths.thigh, leg),
    limb(bones.leftKnee, lengths.shin, leg),
    limb(bones.rightHip, lengths.thigh, leg),
    limb(bones.rightKnee, lengths.shin, leg),
  ];
}

/**
 * Lengthens each limb thrown out straight, along its own bone, so a punch or kick reaches further on
 * screen. The hand anchor is scaled back, so a held prop keeps its size.
 */
function stretchLimbs({ bones, rightHand }: AvatarBones, pose: JointAngles): void {
  bones.leftShoulder.scale.y = limbReach(pose.leftShoulder, pose.leftElbow, ARM_REACH_GAIN);
  bones.rightShoulder.scale.y = limbReach(pose.rightShoulder, pose.rightElbow, ARM_REACH_GAIN);
  bones.leftHip.scale.y = limbReach(pose.leftHip, pose.leftKnee, LEG_REACH_GAIN);
  bones.rightHip.scale.y = limbReach(pose.rightHip, pose.rightKnee, LEG_REACH_GAIN);
  rightHand.scale.y = 1 / bones.rightShoulder.scale.y;
}

/**
 * Makes the function that poses the bones, standing the model on its feet. The torso twists less than
 * the built figure's, since a model made from one front drawing has little to show from behind.
 */
function poseApplier(
  rig: AvatarBones,
  joints: AvatarJoints,
  entry: AvatarEntry,
  depth: number,
): (pose: JointAngles) => JointAngles {
  const poseJoints = poseJointsOf(rig);
  const { pelvis } = rig.bones;
  const sole = (joints.leftLeg.end[1] + joints.rightLeg.end[1]) * HALF;
  const posed: JointAngles = { ...GUARD };
  return (pose) => {
    Object.assign(posed, raiseGuard(limitForwardTuck(pose)));
    posed.torsoTwist = pose.torsoTwist * TWIST_SHARE;
    const clearance = lyingClearance(depth, posed.bodyPitch);
    pelvis.position.y = pelvisHeight(posed, rig.lengths.thigh, rig.lengths.shin, clearance) + sole;
    applyJointAngles(poseJoints, posed, entry.landmarks.armSpreadExtra);
    stretchLimbs(rig, posed);
    return posed;
  };
}

/** Builds a fighter rig from its loaded model. */
export function createMeshRig(
  asset: AvatarAsset,
  entry: AvatarEntry,
  visual: FighterVisual,
): FighterRig {
  const height = standingHeight(visual);
  const { geometry, joints } = skinnedGeometry(asset, entry, height);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3();
  const bones = buildAvatarBones(joints);
  const root = new THREE.Group();
  const turn = new THREE.Group();
  root.add(turn);
  turn.add(bones.bones.pelvis);
  const material = rigMaterial(asset);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  turn.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones.ordered));
  const shield = buildShield();
  root.add(shield.group);
  drawWithFigures(root);
  const applyPose = poseApplier(bones, joints, entry, box.max.z - box.min.z);
  let lastPose: JointAngles | null = null;
  return {
    root,
    rightHand: bones.rightHand,
    silhouette: silhouetteOf(bones, joints, entry, height),
    applyFrame(frame: AnimationFrame): void {
      lastPose = applyPose(frame.pose);
      const width = 1 / Math.sqrt(frame.squash);
      root.scale.set(width, frame.squash, width);
    },
    faceViewer(bodyYaw: number): void {
      turn.rotation.y = bodyTurnToViewer(bodyYaw, AVATAR_BODY_TURN);
      if (lastPose !== null) {
        const neckYaw = bodyYaw + turn.rotation.y + lastPose.torsoTwist;
        aimHead(bones.bones.head, lastPose, neckYaw, HEAD_LIFT_SHARE);
      }
    },
    setFlash(strength: number): void {
      material.emissiveIntensity = strength * MESH_FLASH_GAIN;
    },
    setShield(fraction: number, tick: number): void {
      showShield(shield, fraction, tick);
    },
    dispose(): void {
      disposeTree(root);
    },
  };
}
