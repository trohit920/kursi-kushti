/**
 * Drawing-only adjustments of a pose for fighters drawn from 3D models, whose heads are most of their
 * height and whose limbs are short. The head may not tuck down out of view, so a block keeps the face
 * to the camera, and a limb thrown out straight reaches further, so punches and kicks read from the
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
 * Length scale of a limb from its swing at the shoulder or hip and its bend at the elbow or knee: a
 * straight limb swung out level reaches the gain further; a bent, hanging or raised one keeps its length.
 */
export function limbReach(swing: number, bend: number, gain: number): number {
  const overhead = smoothBetween(OVERHEAD_SWING_START, OVERHEAD_SWING_END, swing);
  const out = smoothBetween(REACH_SWING_START, REACH_SWING_FULL, swing) * (1 - overhead);
  const straight = 1 - smoothBetween(STRAIGHT_BEND, BENT_BEND, Math.abs(bend));
  return 1 + gain * out * straight;
}
