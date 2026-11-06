import { describe, expect, it } from 'vitest';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';

const SEED = 42;
const SCRIPT_TICKS = 1500;
const SCRIPT_STEP = 7;
const HASH_MULTIPLIER = 31;
const HASH_MODULUS = 4294967296;
const GOLDEN_HASH = 'f7783241';

/** Builds the scripted input for one fighter at a tick from fixed arithmetic, no randomness. */
function scriptedInput(tick: number, salt: number): InputFrame {
  const phase = Math.trunc(tick / SCRIPT_STEP) + salt;
  return {
    ...NO_INPUT,
    right: phase % 4 === 0,
    left: phase % 5 === 1,
    jump: phase % 11 === 3,
    punch: phase % 6 === 2,
    kick: phase % 9 === 4,
  };
}

/** Cheap deterministic string hash (multiply-and-add, 32-bit), rendered in hex. */
function hashString(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * HASH_MULTIPLIER + text.charCodeAt(i)) % HASH_MODULUS;
  }
  return hash.toString(16);
}

/** Gameplay-only view of a state: what players see, not internal bookkeeping. */
function gameplayProjection(state: MatchState): unknown {
  return {
    tick: state.tick,
    phase: state.phase,
    round: state.round,
    roundWins: state.roundWins,
    fighters: state.fighters.map(({ x, y, health }) => ({ x, y, health })),
  };
}

/** Plays the scripted match and returns the state after every tick. */
function playScript(): MatchState[] {
  const states: MatchState[] = [createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: SEED })];
  for (let tick = 0; tick < SCRIPT_TICKS; tick++) {
    const inputs: [InputFrame, InputFrame] = [scriptedInput(tick, 0), scriptedInput(tick, 3)];
    states.push(stepMatch(states[tick] as MatchState, inputs));
  }
  return states;
}

describe('replay determinism', () => {
  it('produces identical full-state JSON at every tick across two runs', () => {
    const first = playScript().map((state) => JSON.stringify(state));
    const second = playScript().map((state) => JSON.stringify(state));
    expect(second).toEqual(first);
  });

  // The golden hash covers gameplay only. Re-record it only when a task intentionally changes
  // behaviour, and say so in that task's commit message.
  it('matches the recorded gameplay hash after the scripted match', () => {
    const states = playScript();
    const projected = states.map(gameplayProjection);
    expect(hashString(JSON.stringify(projected))).toBe(GOLDEN_HASH);
  });
});
