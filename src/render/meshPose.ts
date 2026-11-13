/**
 * Drawing-only adjustments of a pose for fighters drawn from 3D models, whose heads are most of their
 * height. The head may not tuck down out of view, so a block keeps the face to the camera. Pure
 * angles; the fight's own timing and hit boxes never see these.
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
