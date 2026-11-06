/**
 * Looks up the key poses that give each fighter a body language of their own, apart from the timing
 * logic in animations.ts. Every fighter has its own set, each suiting the props its moves bring out;
 * no two share a windup.
 */

import { POSES_ORATOR, POSES_PRESENTER } from './rosterPosesA';
import { POSES_BROAD, POSES_CLERK, POSES_PERFORMER, POSES_YOUTH } from './rosterPosesB';
import { POSES_ALLY, POSES_BATSMAN, POSES_CHAIR, POSES_COMMANDER } from './rosterPosesC';
import { POSES_CUTTER, POSES_MASCOT, POSES_PHOTOGRAPHER, POSES_WALKER } from './rosterPosesD';
import type { FighterPoses } from './signaturePoseKit';

const SIGN_SWING_SHOULDER = 1.75;

/** Rahool swings the road sign out in front, where the shared build slammed it into the floor. */
const POSES_YATRA: FighterPoses = {
  ...POSES_YOUTH,
  special: {
    windup: POSES_YOUTH.special.windup,
    strike: { ...POSES_YOUTH.special.strike, rightShoulder: SIGN_SWING_SHOULDER },
  },
};

const ROSTER_POSES: Readonly<Record<string, FighterPoses>> = {
  mody: POSES_ORATOR,
  cyber: POSES_PRESENTER,
  gavel: POSES_CHAIR,
  cockroach: POSES_MASCOT,
  shaw: POSES_BROAD,
  kejri: POSES_CLERK,
  rahool: POSES_YATRA,
  palti: POSES_PERFORMER,
  tez: POSES_BATSMAN,
  maya: POSES_COMMANDER,
  akhil: POSES_ALLY,
  ribbon: POSES_CUTTER,
  camera: POSES_PHOTOGRAPHER,
  anna: POSES_WALKER,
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
