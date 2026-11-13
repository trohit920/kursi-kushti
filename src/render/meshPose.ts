/**
 * Drawing-only adjustments of a pose for fighters drawn from 3D models, whose heads are most of their
 * height and whose limbs are short. The head may not tuck down out of view and a guard lifts the fists,
 * so a block reads while the face stays to the camera, and a limb thrown out straight reaches further, so punches and kicks read from the
 * match camera. Pure angles and shares; the fight's own timing and hit boxes never see these.
 */

import { leanTakenBack } from './headAim';
import type { JointAngles } from './poses';

/**
 * Most a model's head may pitch down, in radians, counting the body's lean, the spine's bend, the share
 * of that lean the neck takes back and the head's own pitch. The guard stance sits at about 0.01.
 */
export const MESH_HEAD_DOWN_LIMIT = 0.05;
/** Most a model's spine bends forward, in radians; more swings the big head down over the chest. */
export const MESH_SPINE_BEND_LIMIT = 0.12;
/** Extra length of an arm thrown out straight and level, as a share of its length. */
export const ARM_REACH_GAIN = 0.3;
/** Extra length of a leg kicked out straight; caricature legs are a seventh of the height, so more. */
export const LEG_REACH_GAIN = 0.6;
/** Swing, in radians from hanging down, at which a straight limb starts to reach, and fully reaches. */
const REACH_SWING_START = 0.9;
const REACH_SWING_FULL = 1.4;
/** Swing at which a limb raised overhead starts to give back its reach, and has none left. */
const OVERHEAD_SWING_START = 1.9;
const OVERHEAD_SWING_END = 2.3;
/** Bend, in radians, below which a limb counts as straight, and above which it does not reach at all. */
const STRAIGHT_BEND = 0.35;
const BENT_BEND = 1.2;

/** Most extra forward swing of both upper arms in a guard, in radians, lifting the fists to the face. */
export const GUARD_RAISE = 0.45;
/** Extra outward spread of both arms in a guard, so the fists rise beside the face, not over it. */
const GUARD_SPREAD = 0.15;
/** Elbow bend, in radians, from which arms count as folded into a guard, and fully folded. */
const GUARD_ELBOW_START = 1.9;
const GUARD_ELBOW_FULL = 2.3;
/** Shoulder swing from which folded arms count as held up, and fully up; the stance's lead arm is 0.85. */
const GUARD_SHOULDER_START = 0.95;
const GUARD_SHOULDER_FULL = 1.15;

/** How far a pose pitches the head down, net of the neck taking back part of the lean. */
export function headDownOf(pose: JointAngles): number {
  const lean = pose.bodyPitch + pose.spineBend;
  return lean - leanTakenBack(lean) + pose.headPitch;
}

/** A pose whose spine and head do not tuck forward past the limits; everything else unchanged. */
export function limitForwardTuck(pose: JointAngles): JointAngles {
  const spineBend = Math.min(pose.spineBend, MESH_SPINE_BEND_LIMIT);
  const bent = { ...pose, spineBend };
  const excess = headDownOf(bent) - MESH_HEAD_DOWN_LIMIT;
  if (excess <= 0) return spineBend === pose.spineBend ? pose : bent;
  return { ...bent, headPitch: pose.headPitch - excess };
}

/** Smooth step from 0 at the start to 1 at the end. */
function smoothBetween(start: number, end: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return share * share * (3 - 2 * share);
}

/**
 * How much a pose holds both arms folded up in a guard, 0 to 1: the block and its impact do, while the
 * stance, walking and attacks keep at least one arm low or straight.
 */
export function guardHeld(pose: JointAngles): number {
  const folded = Math.min(pose.leftElbow, pose.rightElbow);
  const raised = Math.min(pose.leftShoulder, pose.rightShoulder);
  return (
    smoothBetween(GUARD_ELBOW_START, GUARD_ELBOW_FULL, folded) *
    smoothBetween(GUARD_SHOULDER_START, GUARD_SHOULDER_FULL, raised)
  );
}

/** A pose whose guard, if it holds one, lifts the fists up beside the face so the block reads. */
export function raiseGuard(pose: JointAngles): JointAngles {
  const held = guardHeld(pose);
  if (held === 0) return pose;
  return {
    ...pose,
    leftShoulder: pose.leftShoulder + GUARD_RAISE * held,
    rightShoulder: pose.rightShoulder + GUARD_RAISE * held,
    leftArmSpread: pose.leftArmSpread + GUARD_SPREAD * held,
    rightArmSpread: pose.rightArmSpread + GUARD_SPREAD * held,
  };
}

/**
 * Length scale of a limb from its swing at the shoulder or hip and its bend at the elbow or knee: a
 * straight limb swung out level reaches the gain further; a bent, hanging or raised one keeps its length.
 */
export function limbReach(swing: number, bend: number, gain: number): number {
  const overhead = smoothBetween(OVERHEAD_SWING_START, OVERHEAD_SWING_END, swing);
  const out = smoothBetween(REACH_SWING_START, REACH_SWING_FULL, swing) * (1 - overhead);
  const straight = 1 - smoothBetween(STRAIGHT_BEND, BENT_BEND, Math.abs(bend));
  return 1 + gain * out * straight;
}
