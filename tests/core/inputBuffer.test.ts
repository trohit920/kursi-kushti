/** The attack input buffer: a press in the last ticks of a stun or recovery fires on the first free tick. */

import { describe, expect, it } from 'vitest';
import { ATTACK_INPUT_BUFFER_TICKS } from '../../src/core/constants';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const STUN_TICKS = 12;

/** A fight in which fighter 0 is in hitstun for STUN_TICKS ticks and fighter 1 is far away. */
function stunned(): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
  state.fighters[0].action = 'hitstun';
  state.fighters[0].actionTicks = STUN_TICKS;
  state.fighters[0].x = 200;
  state.fighters[1].x = 1400;
  return state;
}

/** Steps with a single press made on tick `pressTick` (1 is the first step); returns every state. */
function stepWithPress(start: MatchState, press: InputFrame, pressTick: number, ticks: number) {
  const states: MatchState[] = [];
  let state = start;
  for (let tick = 1; tick <= ticks; tick++) {
    state = stepMatch(state, [tick === pressTick ? press : NO_INPUT, NO_INPUT]);
    states.push(state);
  }
  return states;
}

describe('attack input buffer', () => {
  it.each([1, 2, 3, ATTACK_INPUT_BUFFER_TICKS])(
    'fires a press made %i ticks before the stun ends, on the first free tick',
    (ticksBefore) => {
      const states = stepWithPress(stunned(), PUNCH, STUN_TICKS - ticksBefore, STUN_TICKS + 1);
      for (const state of states.slice(0, STUN_TICKS - 1)) {
        expect(state.fighters[0].action).toBe('hitstun');
        expect(state.fighters[0].attack).toBeNull();
      }
      const free = states[STUN_TICKS - 1];
      expect(free?.fighters[0].attack?.moveId).toBe('punch');
      expect(free?.fighters[0].attack?.frame).toBe(0);
      expect(free?.fighters[0].attackBuffer).toBeNull();
    },
  );

  it('loses a press older than the buffer', () => {
    const pressTick = STUN_TICKS - ATTACK_INPUT_BUFFER_TICKS - 1;
    const states = stepWithPress(stunned(), PUNCH, pressTick, STUN_TICKS + 2);
    for (const state of states) expect(state.fighters[0].attack).toBeNull();
  });

  it('remembers a kick as a kick and keeps the state plain data', () => {
    const states = stepWithPress(stunned(), KICK, STUN_TICKS - 2, STUN_TICKS - 1);
    const waiting = states.at(-1);
    expect(waiting?.fighters[0].attackBuffer).toEqual({
      button: 'kick',
      ticksLeft: ATTACK_INPUT_BUFFER_TICKS - 1,
    });
    expect(JSON.parse(JSON.stringify(waiting))).toEqual(waiting);
  });

  it('fires a press made in the last ticks of a whiffed recovery', () => {
    const move = getMove('punch');
    const total = move.startup + move.active + move.recovery;
    const start = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
    start.fighters[0].x = 200;
    start.fighters[1].x = 1400;
    const first = stepMatch(start, [PUNCH, NO_INPUT]);
    const states = stepWithPress(first, PUNCH, total - 3, total);
    expect(states.at(-1)?.fighters[0].attack?.frame).toBe(0);
    expect(states.at(-2)?.fighters[0].attack?.frame).toBe(total - 1);
  });
});
