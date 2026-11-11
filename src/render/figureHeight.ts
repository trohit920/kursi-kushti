/**
 * How tall a fighter's built figure stands, straight up from the soles to the top of its head, worked
 * out from its look rather than by building it. A modelled fighter is scaled to this height, so camera
 * framing, the floor contact and the sense of size match the figure it stands in for.
 */

import type { FighterVisual } from '../core/types';
import { naturalFigure } from './naturalFigure';
import { SCULPTED_HEAD_LIFT } from './rigFace';
import { BASE_HEAD_RADIUS, FOOT_HEIGHT_SCALE, NECK_OVERLAP, PERCENT } from './rigSkeleton';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';

const HEAD_DIAMETERS = 2;

/** Height of a fighter's figure standing straight, in scene units. */
export function standingHeight(look: FighterVisual): number {
  const visual = naturalFigure(look);
  const headRadius = (BASE_HEAD_RADIUS * visual.headScalePct) / PERCENT;
  const lift = visual.face === undefined ? 0 : SCULPTED_HEAD_LIFT * headRadius;
  const sole = (visual.limbRadius / UNITS) * FOOT_HEIGHT_SCALE;
  const body = (visual.legLength + visual.torsoHeight) / UNITS;
  return sole + body + headRadius * HEAD_DIAMETERS - NECK_OVERLAP + lift;
}
