/** The perfect-block window survives the end of blockstun: a press made while blocked still counts. */

import { describe, expect, it } from 'vitest';
import { getFighterDef } from '../../src/core/data/fighters';
import { createMatch, stepMatch } from '../../src/core/match';
import { NO_INPUT } from '../../src/core/types';
import { ROSTER_IDS, skipIntro } from './helpers';

const SEED = 42;
const ATTACKER_X = 800;
const DEFENDER_X = 880;
const FIRST_PUNCH_TICK = 40;
const SECOND_PUNCH_DELAY = 14;
const SWEEP_TICKS = 100;
const MAX_PRESS_OFFSET = 30;

/** True when a parry re-pressed `offset` ticks after the first block turns the second punch into a perfect block. */
function isPerfect(defenderId: string, offset: number): boolean {
  let state = skipIntro(createMatch({ fighterIds: ['mody', defenderId], seed: SEED }));
  state.fighters[0].x = ATTACKER_X;
  state.fighters[1].x = DEFENDER_X;
  let blockTick = -1;
  for (let tick = 0; tick < SWEEP_TICKS; tick++) {
    const since = tick - blockTick;
    const holding = blockTick < 0 || since >= offset;
    const punch = tick === FIRST_PUNCH_TICK || (blockTick >= 0 && since === SECOND_PUNCH_DELAY);
    state = stepMatch(state, [
      { ...NO_INPUT, punch },
      { ...NO_INPUT, parry: holding },
    ]);
    if (blockTick < 0 && state.events.some((event) => event.type === 'block')) blockTick = tick;
    else if (blockTick >= 0 && state.events.some((event) => event.type === 'perfectBlock')) {
      return true;
    }
  }
  return false;
}

describe('perfect-block press window', () => {
  it.each(ROSTER_IDS)('%s: a press from the end of blockstun back through it is perfect', (id) => {
    const offsets = Array.from({ length: MAX_PRESS_OFFSET + 1 }, (_, index) => index).filter(
      (offset) => isPerfect(id, offset),
    );
    const window = getFighterDef(id).perfectWindowTicks;
    const last = offsets.at(-1) ?? -1;
    expect(offsets.length).toBe(window + 1);
    expect(offsets).toEqual(
      Array.from({ length: window + 1 }, (_, index) => last - window + index),
    );
  });
});
