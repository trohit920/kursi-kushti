/**
 * Looks up the key poses that give each fighter a body language of their own, apart from the timing
 * logic in animations.ts. The pose data itself lives in the two roster files.
 */

import { BHASHAN, CHHOTE, DASHBOARD, DUMDAAR } from './rosterPosesA';
import { CANTEEN, FILEBABU, ILAKA, RETAKE } from './rosterPosesB';
import type { FighterPoses } from './signaturePoseKit';

const ROSTER_POSES: Readonly<Record<string, FighterPoses>> = {
  bhashan: BHASHAN,
  dashboard: DASHBOARD,
  dumdaar: DUMDAAR,
  chhote: CHHOTE,
  ilaka: ILAKA,
  filebabu: FILEBABU,
  canteen: CANTEEN,
  retake: RETAKE,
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
