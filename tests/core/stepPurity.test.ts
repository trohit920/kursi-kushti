/** stepMatch must leave its input untouched, including a fighter's live attack buffer. */

import { describe, expect, it } from 'vitest';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { skipIntro } from './helpers';

const SEED = 42;
const STUN_TICKS = 12;
const BUFFER_TICKS = 6;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };

/** Fighter 0 in hitstun with a remembered punch that is still fresh. */
function withLiveBuffer(): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
  state.fighters[0].action = 'hitstun';
  state.fighters[0].actionTicks = STUN_TICKS;
  state.fighters[0].x = 200;
  state.fighters[1].x = 1400;
  state.fighters[0].attackBuffer = { button: 'punch', ticksLeft: BUFFER_TICKS };
  return state;
}

/** Freezes an object and everything inside it, so any later write throws. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

describe('stepMatch purity', () => {
  it('does not change the input state when a buffer is live', () => {
    const state = withLiveBuffer();
    const before = JSON.stringify(state);
    stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(JSON.stringify(state)).toBe(before);
    expect(state.fighters[0].attackBuffer?.ticksLeft).toBe(BUFFER_TICKS);
  });

  it('steps a deeply frozen state with a live buffer, with and without a new press', () => {
    const state = deepFreeze(withLiveBuffer());
    expect(() => stepMatch(state, [NO_INPUT, NO_INPUT])).not.toThrow();
    expect(() => stepMatch(state, [PUNCH, NO_INPUT])).not.toThrow();
  });

  it('gives each step its own buffer object', () => {
    const state = withLiveBuffer();
    const next = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(next.fighters[0].attackBuffer).not.toBe(state.fighters[0].attackBuffer);
    expect(next.fighters[0].attackBuffer?.ticksLeft).toBe(BUFFER_TICKS - 1);
  });
});
