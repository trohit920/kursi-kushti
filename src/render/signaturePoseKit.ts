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

/** Joint changes that make a fighter's poses differ from the build they borrow. */
export interface PoseTweaks {
  stance: Partial<JointAngles>;
  special: Partial<JointAngles>;
  super: Partial<JointAngles>;
  win: Partial<JointAngles>;
}

/** Copies a pose with a few joints changed. */
function nudge(base: JointAngles, changes: Partial<JointAngles>): JointAngles {
  return { ...base, ...changes };
}

/** Builds a fighter's poses from a shared build, changing a few joints in every key pose. */
export function variantOf(base: FighterPoses, tweaks: PoseTweaks): FighterPoses {
  return {
    stance: nudge(base.stance, tweaks.stance),
    special: {
      windup: nudge(base.special.windup, tweaks.special),
      strike: nudge(base.special.strike, tweaks.special),
    },
    super: {
      windup: nudge(base.super.windup, tweaks.super),
      strike: nudge(base.super.strike, tweaks.super),
    },
    win: nudge(base.win, tweaks.win),
  };
}
