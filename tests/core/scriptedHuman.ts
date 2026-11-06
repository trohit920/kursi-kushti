/** Test helper: a scripted casual player that walks in on both floor axes and plays the fighter's first signature sequence. */

import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import {
  type AttackButton,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';

/** Distance in world units short of punch reach at which the human stops walking in. */
const CLOSE_ENOUGH = 20;

/** Offset on one axis, in world units, under which the human does not press that direction. */
const ALIGN = 12;

/** A scripted human as side 0: walks in, then plays the fighter's first signature sequence. */
export function human(state: MatchState): InputFrame {
  const me = state.fighters[0];
  const foe = state.fighters[1];
  const sequence: AttackButton[] = getFighterDef(me.id).combos[0].sequence;
  const reach = getMove('punch').reach;
  const idle = me.action === 'idle' || me.action === 'walk' || me.action === 'jump';
  const busy = me.attack !== null;
  if (!idle && !busy) return { ...NO_INPUT };
  const gapX = foe.x - me.x;
  const gapZ = foe.z - me.z;
  if (!busy && me.chain.length === 0 && gapX * gapX + gapZ * gapZ > (reach - CLOSE_ENOUGH) ** 2) {
    return {
      ...NO_INPUT,
      right: gapX > ALIGN,
      left: gapX < -ALIGN,
      down: gapZ > ALIGN,
      up: gapZ < -ALIGN,
    };
  }
  const next = sequence[me.chain.length];
  const attack = me.attack;
  const cancelable = attack?.connected === true && attack.frame >= getMove(attack.moveId).startup;
  if (next === undefined || (busy && !cancelable)) return { ...NO_INPUT };
  const held = me.previousInput[next];
  return { ...NO_INPUT, [next]: !held };
}
