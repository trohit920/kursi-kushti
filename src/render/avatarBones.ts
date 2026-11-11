/**
 * Builds the bones of a fighter model from its fitted joints, in the model's rest pose. Arm and leg bones
 * point down their limbs as the model stands (arms angled out in an A-pose), with each child one bone
 * length down its parent's -Y, exactly as the built figure's joints hang. A pose then replaces these
 * rest turns with the game's angles, so a spread of zero hangs the arm straight down on either rig.
 */

import * as THREE from 'three';
import {
  type AvatarJoints,
  BONE_NAMES,
  BONE_PARENT,
  type BoneName,
  type ChainPoints,
  type Vec3,
} from './avatarSkeleton';

/** The bones of a model, by name, with the anchor a held prop rides on. */
export interface AvatarBones {
  bones: Record<BoneName, THREE.Bone>;
  /** In skinning order, as BONE_NAMES lists them. */
  ordered: THREE.Bone[];
  /** At the right wrist, one forearm down the right elbow bone. */
  rightHand: THREE.Group;
  /** Bone lengths, for posing and the silhouette. */
  lengths: {
    upperArm: number;
    forearm: number;
    thigh: number;
    shin: number;
    spine: number;
    head: number;
  };
}

const DOWN = new THREE.Vector3(0, -1, 0);

/** World position and rest turn of every bone. */
interface RestPlacement {
  position: Vec3;
  /** Unit direction the bone points down, or null for an upright bone. */
  points: Vec3 | null;
}

/** Unit direction from one point to another. */
function directionOf(from: Vec3, to: Vec3): Vec3 {
  const vector = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  return [vector.x, vector.y, vector.z];
}

/** Where each bone sits and which way it points at rest. */
function restPlacements(joints: AvatarJoints): Record<BoneName, RestPlacement> {
  const limb = (chain: ChainPoints, end: Vec3): [RestPlacement, RestPlacement] => [
    { position: chain.root, points: directionOf(chain.root, chain.bend) },
    { position: chain.bend, points: directionOf(chain.bend, end) },
  ];
  const [leftShoulder, leftElbow] = limb(joints.leftArm, joints.leftArm.end);
  const [rightShoulder, rightElbow] = limb(joints.rightArm, joints.rightArm.end);
  const [leftHip, leftKnee] = limb(joints.leftLeg, joints.leftLeg.end);
  const [rightHip, rightKnee] = limb(joints.rightLeg, joints.rightLeg.end);
  return {
    pelvis: { position: joints.pelvis, points: null },
    spine: { position: joints.pelvis, points: null },
    head: { position: joints.neck, points: null },
    leftShoulder,
    leftElbow,
    rightShoulder,
    rightElbow,
    leftHip,
    leftKnee,
    rightHip,
    rightKnee,
  };
}

/** Builds the bones in their rest pose, each placed in its parent's frame. */
export function buildAvatarBones(joints: AvatarJoints): AvatarBones {
  const placements = restPlacements(joints);
  const worldTurns = new Map<BoneName, THREE.Quaternion>();
  const bones = {} as Record<BoneName, THREE.Bone>;
  for (const name of BONE_NAMES) {
    const bone = new THREE.Bone();
    bone.name = name;
    const placement = placements[name];
    const parentName = BONE_PARENT[name];
    const parentTurn = parentName === null ? new THREE.Quaternion() : worldTurns.get(parentName);
    const worldTurn = new THREE.Quaternion();
    if (placement.points !== null) {
      worldTurn.setFromUnitVectors(DOWN, new THREE.Vector3(...placement.points));
    }
    worldTurns.set(name, worldTurn);
    const undoParent = (parentTurn ?? new THREE.Quaternion()).clone().invert();
    const parentPosition = parentName === null ? [0, 0, 0] : placements[parentName].position;
    bone.position
      .set(...placement.position)
      .sub(new THREE.Vector3(...(parentPosition as [number, number, number])))
      .applyQuaternion(undoParent);
    bone.quaternion.copy(undoParent.multiply(worldTurn));
    if (parentName !== null) bones[parentName].add(bone);
    bones[name] = bone;
  }
  const length = (from: Vec3, to: Vec3): number =>
    new THREE.Vector3(...from).distanceTo(new THREE.Vector3(...to));
  const forearm = length(joints.rightArm.bend, joints.rightArm.end);
  const rightHand = new THREE.Group();
  rightHand.position.set(0, -forearm, 0);
  bones.rightElbow.add(rightHand);
  return {
    bones,
    ordered: BONE_NAMES.map((name) => bones[name]),
    rightHand,
    lengths: {
      upperArm: length(joints.rightArm.root, joints.rightArm.bend),
      forearm,
      thigh: length(joints.rightLeg.root, joints.rightLeg.bend),
      shin: length(joints.rightLeg.bend, joints.rightLeg.end),
      spine: length(joints.pelvis, joints.neck),
      head: length(joints.neck, joints.headTop),
    },
  };
}
