/**
 * Looks up the key poses that give each fighter a body language of their own, apart from the timing
 * logic in animations.ts. Eight builds have hand-written poses; the other six fighters borrow the
 * nearest build and change a few joints, until their own looks arrive.
 */

import { POSES_HEAVY, POSES_ORATOR, POSES_PRESENTER, POSES_TALL } from './rosterPosesA';
import { POSES_BROAD, POSES_CLERK, POSES_PERFORMER, POSES_YOUTH } from './rosterPosesB';
import { type FighterPoses, variantOf } from './signaturePoseKit';

const ROSTER_POSES: Readonly<Record<string, FighterPoses>> = {
  mody: POSES_ORATOR,
  cyber: POSES_PRESENTER,
  khargosh: POSES_HEAVY,
  cockroach: POSES_TALL,
  shaw: POSES_BROAD,
  kejri: POSES_CLERK,
  rahool: POSES_YOUTH,
  palti: POSES_PERFORMER,
  tez: variantOf(POSES_ORATOR, {
    stance: { bodyPitch: 0.14, legSpread: 0.12 },
    special: { spineBend: 0.1 },
    super: { headPitch: 0.1 },
    win: { rightArmSpread: 0.5 },
  }),
  maya: variantOf(POSES_PERFORMER, {
    stance: { headPitch: -0.2, leftElbow: 1.2 },
    special: { headRoll: 0.1 },
    super: { torsoTwist: 0.12 },
    win: { headPitch: -0.2 },
  }),
  akhil: variantOf(POSES_TALL, {
    stance: { spineBend: 0.2, headRoll: 0.08 },
    special: { torsoTwist: 0.14 },
    super: { bodyPitch: 0.08 },
    win: { leftShoulder: 0.5 },
  }),
  autobhau: variantOf(POSES_HEAVY, {
    stance: { legSpread: 0.18, headPitch: 0.08 },
    special: { bodyTurn: 0.1 },
    super: { spineBend: 0.12 },
    win: { rightElbow: 0.5 },
  }),
  camera: variantOf(POSES_CLERK, {
    stance: { rightElbow: 1.4, headPitch: 0.1 },
    special: { headRoll: -0.1 },
    super: { torsoTwist: -0.12 },
    win: { leftElbow: 0.6 },
  }),
  anna: variantOf(POSES_BROAD, {
    stance: { torsoTwist: 0.1, leftKnee: 0.3 },
    special: { bodyTurn: -0.1 },
    super: { headPitch: -0.12 },
    win: { rightShoulder: 2.4 },
  }),
};

/** Raised when a fighter has no signature poses. */
export class MissingPosesError extends Error {
  constructor(fighterId: string) {
    super(`No signature poses for fighter: ${fighterId}`);
    this.name = 'MissingPosesError';
  }
}

/** Looks up the signature poses of a fighter. */
export function posesOf(fighterId: string): FighterPoses {
  const poses = ROSTER_POSES[fighterId];
  if (poses === undefined) throw new MissingPosesError(fighterId);
  return poses;
}
