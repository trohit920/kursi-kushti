/**
 * How the match camera moves from frame to frame: it eases toward the framing it wants, faster and
 * capped while a zone is on the floor, then is pushed only as far as needed to keep what must stay
 * in view. Pure maths on poses from cameraFraming; nothing here touches Three.js.
 */

import {
  type CameraPose,
  clamp,
  type FrameSubjects,
  limitsFor,
  type SafeFrame,
} from './cameraFraming';
import { lerp, smoothingFactor } from './viewMath';

/** Share of the gap to its target the camera closes per tick. */
export const CAMERA_RATE = 0.09;
/** The gentler follow used under reduced motion. */
export const CAMERA_REDUCED_RATE = 0.04;
/**
 * While a zone is live the camera closes on a framing that includes it this much faster, so it is in
 * view by the zone's first active tick (the shortest startup is well over 20 ticks).
 */
export const CAMERA_ZONE_RATE = 0.2;
export const CAMERA_REDUCED_ZONE_RATE = 0.14;
/** Most any one pose coordinate moves per tick while a zone is live, in scene units: never a cut. */
export const CAMERA_ZONE_MAX_STEP = 0.42;
export const CAMERA_REDUCED_ZONE_MAX_STEP = 0.3;
/** Eases a pose toward a target by a share from smoothingFactor; changes the pose in place. */
export function followPose(pose: CameraPose, target: CameraPose, amount: number): void {
  pose.yaw = lerp(pose.yaw, target.yaw, amount);
  pose.side = lerp(pose.side, target.side, amount);
  pose.rise = lerp(pose.rise, target.rise, amount);
  pose.back = lerp(pose.back, target.back, amount);
}

/** What decides how fast the camera moves this frame. */
export interface CameraStepMode {
  /** True while any zone is on the floor, warning or live. */
  zonesLive: boolean;
  reduced: boolean;
}

/** One coordinate's move toward a target by a share, no further than a limit. */
function cappedStep(from: number, to: number, amount: number, limit: number): number {
  const step = (to - from) * amount;
  return from + Math.min(limit, Math.max(-limit, step));
}

/**
 * Moves the camera one frame. Zones arrive only through the target, at their own faster capped rate,
 * so a zone starting is a quick pull back and never a cut. `held` is what must never leave the frame:
 * the fighters, plus any zone already at its active tick.
 */
export function stepCamera(
  pose: CameraPose,
  target: CameraPose,
  held: FrameSubjects,
  aspect: number,
  safe: SafeFrame,
  elapsedTicks: number,
  mode: CameraStepMode,
): void {
  if (mode.zonesLive) {
    const rate = mode.reduced ? CAMERA_REDUCED_ZONE_RATE : CAMERA_ZONE_RATE;
    const perTick = mode.reduced ? CAMERA_REDUCED_ZONE_MAX_STEP : CAMERA_ZONE_MAX_STEP;
    const amount = smoothingFactor(rate, elapsedTicks);
    const limit = perTick * Math.max(0, elapsedTicks);
    pose.yaw = lerp(pose.yaw, target.yaw, amount);
    pose.side = cappedStep(pose.side, target.side, amount, limit);
    pose.rise = cappedStep(pose.rise, target.rise, amount, limit);
    pose.back = cappedStep(pose.back, target.back, amount, limit);
  } else {
    const rate = mode.reduced ? CAMERA_REDUCED_RATE : CAMERA_RATE;
    followPose(pose, target, smoothingFactor(rate, elapsedTicks));
  }
  holdInFrame(pose, held, aspect, safe);
}

/** Moves a lagging pose only as far as needed to keep every subject in the safe frame. */
export function holdInFrame(
  pose: CameraPose,
  subjects: FrameSubjects,
  aspect: number,
  safe: SafeFrame,
): void {
  const limits = limitsFor(subjects, pose.yaw, aspect, safe);
  pose.back = Math.max(pose.back, limits.back);
  pose.side = clamp(
    pose.side,
    limits.rightLimit - limits.tanRight * pose.back,
    limits.tanLeft * pose.back - limits.leftLimit,
  );
  pose.rise = clamp(
    pose.rise,
    limits.topLimit - limits.tanTop * pose.back,
    limits.tanBottom * pose.back - limits.bottomLimit,
  );
}
