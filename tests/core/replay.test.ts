import { describe, expect, it } from 'vitest';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';

const SEED = 42;
const SCRIPT_TICKS = 1500;
const SCRIPT_STEP = 7;
const HASH_MULTIPLIER = 31;
const HASH_MODULUS = 4294967296;
const GOLDEN_HASH = '945f7292';
const DEPTH_GOLDEN_HASH = 'bd663d0d';
const DEPTH_STEP = 5;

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

/** Like scriptedInput, but the fighters close in and also walk on the depth axis, so z, lock-on and floor boxes are in play. */
function depthInput(tick: number, salt: number): InputFrame {
  const phase = Math.trunc(tick / DEPTH_STEP) + salt;
  const inward = salt === 0 ? 'right' : 'left';
  return {
    ...NO_INPUT,
    [inward]: phase % 4 !== 0,
    up: phase % 7 === 2,
    down: phase % 8 === 5,
    jump: phase % 17 === 3,
    punch: phase % 6 === 2,
    kick: phase % 9 === 4,
    special: phase % 13 === 6,
    super: phase % 29 === 11,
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

/** Gameplay view that also covers depth: position on both floor axes, health and facing. */
function depthProjection(state: MatchState): unknown {
  return {
    tick: state.tick,
    phase: state.phase,
    round: state.round,
    roundWins: state.roundWins,
    fighters: state.fighters.map(({ x, y, z, health, facingX, facingZ }) => ({
      x,
      y,
      z,
      health,
      facingX,
      facingZ,
    })),
  };
}

/** Plays a scripted match and returns the state after every tick. */
function playScript(
  input: (tick: number, salt: number) => InputFrame = scriptedInput,
): MatchState[] {
  const states: MatchState[] = [createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED })];
  for (let tick = 0; tick < SCRIPT_TICKS; tick++) {
    const inputs: [InputFrame, InputFrame] = [input(tick, 0), input(tick, 3)];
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

  // A second golden hash with depth in play: it covers z and the facing vectors, which the first
  // script never moves. Re-record it only for an intended change to behaviour on the floor.
  it('matches the recorded depth hash after the depth script', () => {
    const states = playScript(depthInput);
    const depths = states.map((state) => state.fighters.map((fighter) => fighter.z));
    expect(new Set(depths.flat()).size).toBeGreaterThan(1);
    const damaged = states.some((state) => state.fighters.some((f) => f.health < f.maxHealth));
    expect(damaged).toBe(true);
    expect(hashString(JSON.stringify(states.map(depthProjection)))).toBe(DEPTH_GOLDEN_HASH);
  });

  it('replays the depth script identically', () => {
    const first = playScript(depthInput).map((state) => JSON.stringify(state));
    const second = playScript(depthInput).map((state) => JSON.stringify(state));
    expect(second).toEqual(first);
  });
});
