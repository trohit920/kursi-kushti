/** Test helper: animates a fighter with the definition its id has in the roster. */

import { getFighterDef } from '../../src/core/data/fighters';
import type { FighterState } from '../../src/core/types';
import {
  type AnimationContext,
  type AnimationFrame,
  animationFor,
} from '../../src/render/animations';

/** Same as animationFor, with the fighter's roster definition looked up from its id. */
export function animate(
  fighter: FighterState,
  tick: number,
  context?: AnimationContext,
): AnimationFrame {
  return animationFor(fighter, getFighterDef(fighter.id), tick, context);
}
