/**
 * Puts a fighter's joints into a pose, whatever the joints are: the groups of the built toy figure or the
 * bones of a skinned model. Both rigs share these angle conventions, so one pose looks the same on
 * either, and a head is aimed at the viewer the same way.
 */

import * as THREE from 'three';
import { CHIN_LIFT, leanTakenBack, turnToViewer } from './headAim';
import type { JointAngles } from './poses';

/** The joints of one limb, from where it hangs to its bend. */
export interface LimbJoints {
  root: THREE.Object3D;
  bend: THREE.Object3D;
}

/** Every joint a pose turns, apart from the pelvis's height. */
export interface PoseJoints {
  pelvis: THREE.Object3D;
  spine: THREE.Object3D;
  head: THREE.Object3D;
  leftArm: LimbJoints;
  rightArm: LimbJoints;
  leftLeg: LimbJoints;
  rightLeg: LimbJoints;
}

/** Sets a shoulder or hip: spread first, then swing. Side +1 is the fighter's left (+X). */
function setLimbRoot(joint: THREE.Object3D, swing: number, spread: number, side: 1 | -1): void {
  joint.rotation.set(-swing, 0, side * spread);
}

/** Turns every joint to a pose; the caller sets the pelvis's height. */
export function applyJointAngles(joints: PoseJoints, pose: JointAngles, armSpreadExtra = 0): void {
  const { pelvis, spine, head, leftArm, rightArm, leftLeg, rightLeg } = joints;
  pelvis.rotation.x = pose.bodyPitch;
  spine.rotation.set(pose.spineBend, pose.torsoTwist, 0);
  head.rotation.set(pose.headPitch, -pose.torsoTwist, pose.headRoll);
  setLimbRoot(leftArm.root, pose.leftShoulder, pose.leftArmSpread + armSpreadExtra, 1);
  setLimbRoot(rightArm.root, pose.rightShoulder, pose.rightArmSpread + armSpreadExtra, -1);
  leftArm.bend.rotation.set(-pose.leftElbow, 0, 0);
  rightArm.bend.rotation.set(-pose.rightElbow, 0, 0);
  setLimbRoot(leftLeg.root, pose.leftHip, pose.legSpread, 1);
  setLimbRoot(rightLeg.root, pose.rightHip, pose.legSpread, -1);
  leftLeg.bend.rotation.set(pose.leftKnee, 0, 0);
  rightLeg.bend.rotation.set(pose.rightKnee, 0, 0);
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const scratchTurn = new THREE.Quaternion();

/**
 * Aims a head at the viewer: first against the body's lean, then round on the neck, then its own pose.
 * Lift scales the chin lift, for a head whose pivot sits lower than a sculpted head's centre.
 */
export function aimHead(head: THREE.Object3D, pose: JointAngles, bodyYaw: number, lift = 1): void {
  head.quaternion.setFromAxisAngle(AXIS_X, -leanTakenBack(pose.bodyPitch + pose.spineBend));
  head.quaternion.multiply(scratchTurn.setFromAxisAngle(AXIS_Y, turnToViewer(bodyYaw)));
  head.quaternion.multiply(scratchTurn.setFromAxisAngle(AXIS_X, pose.headPitch - CHIN_LIFT * lift));
  head.quaternion.multiply(scratchTurn.setFromAxisAngle(AXIS_Z, pose.headRoll));
}
