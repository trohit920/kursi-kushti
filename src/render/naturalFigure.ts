/**
 * Brings a fighter with the plain sphere head, the costumed mascot or a player's creation, to the same
 * natural figure as the sculpted leaders, at build time. Saved creator choices keep their values, so
 * nothing already saved stops loading; a fighter with face data is drawn exactly as its data says.
 */

import type { FighterVisual } from '../core/types';

/** How far a plain figure's measures move to meet the sculpted leaders' proportions. */
const TORSO_HEIGHT_SCALE = 1.18;
const LEG_SCALE = 1.4;
const ARM_SCALE = 1.14;
const LIMB_SCALE = 0.9;
const HEAD_SCALE = 0.8;

/** The look a rig is built from: a sculpted fighter's own, or a plain one's in natural proportions. */
export function naturalFigure(visual: FighterVisual): FighterVisual {
  if (visual.face !== undefined) return visual;
  return {
    ...visual,
    torsoHeight: visual.torsoHeight * TORSO_HEIGHT_SCALE,
    legLength: visual.legLength * LEG_SCALE,
    armLength: visual.armLength * ARM_SCALE,
    limbRadius: visual.limbRadius * LIMB_SCALE,
    headScalePct: visual.headScalePct * HEAD_SCALE,
  };
}
