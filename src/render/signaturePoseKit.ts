/**
 * The small kit the fighters' signature poses are written with: the shape of one fighter's poses and
 * a helper that changes a few joints of the shared guard. Pure data, with no timing logic.
 */

import { GUARD, type JointAngles } from './poses';

/** The two poses a signature move is keyed around. */
export interface SignatureKeys {
  windup: JointAngles;
  strike: JointAngles;
}

/** Every pose that belongs to one fighter. */
export interface FighterPoses {
  stance: JointAngles;
  special: SignatureKeys;
  super: SignatureKeys;
  win: JointAngles;
}

/** Builds a pose by changing a few joints of the guard. */
export function pose(changes: Partial<JointAngles>): JointAngles {
  return { ...GUARD, ...changes };
}
