/** No Man Standing: the shrink schedule, the warning, the drain, the double KO and the AI's feet. */

import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES } from '../../src/core/ai/difficulty';
import { ARENA_DEPTH, ARENA_WIDTH, TICKS_PER_SECOND } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import type { FloorRect, NoMansRules } from '../../src/core/modes/modeTypes';
import {
  isNoManStanding,
  isOutside,
  NOMANS_DAMAGE_PER_TICK,
  NOMANS_MIN_DEPTH,
  NOMANS_MIN_WIDTH,
  NOMANS_STEP_TICKS,
  NOMANS_STEPS,
  NOMANS_WARNING_TICKS,
  safeRectAt,
} from '../../src/core/modes/noMans';
import { type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const MIDDLE_X = 800;
const MIDDLE_Z = 450;
const SHRINK_SECONDS = 90;
const WHOLE_FLOOR: FloorRect = { minX: 0, maxX: ARENA_WIDTH, minZ: 0, maxZ: ARENA_DEPTH };

/** A no man fight past its intro, with both fighters on the middle. */
function fight(): MatchState {
  const state = skipIntro(
    createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED, rules: 'nomans' }),
  );
  state.fighters[0].x = MIDDLE_X - 200;
  state.fighters[1].x = MIDDLE_X + 200;
  return state;
}

/** The rules of a no man match. */
function rulesOf(state: MatchState): NoMansRules {
  if (state.rules.kind !== 'nomans') throw new TypeError('Not a no man match');
  return state.rules;
}

describe('the shrink schedule', () => {
  it('starts on the whole floor with one fall and no clock pressure', () => {
    const state = fight();
    expect(state.maxRounds).toBe(1);
    expect(rulesOf(state).safe).toEqual(WHOLE_FLOOR);
    expect(rulesOf(state).warning).toBeNull();
  });

  it('shrinks in steps on both axes, centred, to the minimum in 90 seconds', () => {
    expect(NOMANS_STEPS * NOMANS_STEP_TICKS).toBe(SHRINK_SECONDS * TICKS_PER_SECOND);
    let previous = safeRectAt(0);
    expect(previous).toEqual(WHOLE_FLOOR);
    for (let step = 1; step <= NOMANS_STEPS; step++) {
      const rect = safeRectAt(step);
      expect(rect.minX).toBeGreaterThan(previous.minX);
      expect(rect.maxX).toBeLessThan(previous.maxX);
      expect(rect.minZ).toBeGreaterThan(previous.minZ);
      expect(rect.maxZ).toBeLessThan(previous.maxZ);
      expect(rect.minX + rect.maxX).toBe(ARENA_WIDTH);
      expect(rect.minZ + rect.maxZ).toBe(ARENA_DEPTH);
      previous = rect;
    }
    expect(previous.maxX - previous.minX).toBe(NOMANS_MIN_WIDTH);
    expect(previous.maxZ - previous.minZ).toBe(NOMANS_MIN_DEPTH);
  });

  it('keeps the minimum wide enough for a kick and a walk round it', () => {
    expect(NOMANS_MIN_WIDTH).toBeGreaterThanOrEqual(400);
    expect(NOMANS_MIN_DEPTH).toBeGreaterThanOrEqual(240);
  });

  it('shows the next floor a few seconds ahead, then moves to it', () => {
    let state = fight();
    state = run(state, [NO_INPUT, NO_INPUT], NOMANS_STEP_TICKS - NOMANS_WARNING_TICKS - 1);
    expect(rulesOf(state).warning).toBeNull();
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(rulesOf(state).warning).toEqual(safeRectAt(1));
    expect(rulesOf(state).safe).toEqual(WHOLE_FLOOR);
    expect(state.events).toContainEqual({ type: 'floorWarning', step: 1 });
    state = run(state, [NO_INPUT, NO_INPUT], NOMANS_WARNING_TICKS - 1);
    expect(rulesOf(state).safe).toEqual(WHOLE_FLOOR);
    state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(rulesOf(state).safe).toEqual(safeRectAt(1));
    expect(rulesOf(state).warning).toBeNull();
    expect(rulesOf(state).step).toBe(1);
    expect(state.events).toContainEqual({ type: 'floorShrink', step: 1 });
  });

  it('holds the minimum once it is reached', () => {
    let state = fight();
    state.fighters[0].x = MIDDLE_X - 100;
    state.fighters[1].x = MIDDLE_X + 100;
    state = run(state, [NO_INPUT, NO_INPUT], NOMANS_STEP_TICKS * NOMANS_STEPS + 2000);
    expect(rulesOf(state).step).toBe(NOMANS_STEPS);
    expect(rulesOf(state).safe).toEqual(safeRectAt(NOMANS_STEPS));
    expect(rulesOf(state).warning).toBeNull();
    expect(state.fighters[0].health).toBe(state.fighters[0].maxHealth);
  });
});

describe('outside the line', () => {
  /** A fight on a later floor with fighter 0 out on the edge and fighter 1 inside. */
  function outsideFight(): MatchState {
    const state = fight();
    const safe = safeRectAt(3);
    state.rules = { ...rulesOf(state), step: 3, safe };
    state.fighters[0].x = safe.minX - 60;
    state.fighters[0].z = MIDDLE_Z;
    return state;
  }

  it('takes 2 health a tick outside, none inside, and pushes nobody', () => {
    const start = outsideFight();
    const { x, z } = start.fighters[0];
    expect(NOMANS_DAMAGE_PER_TICK).toBe(2);
    expect(isOutside(rulesOf(start).safe, x, z)).toBe(true);
    const state = run(start, [NO_INPUT, NO_INPUT], 10);
    expect(state.fighters[0].health).toBe(start.fighters[0].health - 20);
    expect(state.fighters[1].health).toBe(start.fighters[1].health);
    expect(state.fighters[0].x).toBe(x);
    expect(state.fighters[0].z).toBe(z);
  });

  it('never mutates its input while draining', () => {
    const state = deepFreeze(outsideFight());
    expect(() => stepMatch(state, [NO_INPUT, NO_INPUT])).not.toThrow();
  });

  it('ends on one fall with the other fighter the winner', () => {
    const state = outsideFight();
    state.fighters[0].health = 4;
    const after = run(state, [NO_INPUT, NO_INPUT], 2);
    expect(after.phase).toBe('roundEnd');
    expect(after.roundWins).toEqual([0, 1]);
    expect(isNoManStanding(after)).toBe(false);
  });

  it('calls a double KO a draw titled no man standing', () => {
    const state = outsideFight();
    state.fighters[1].x = rulesOf(state).safe.maxX + 60;
    state.fighters[0].health = 4;
    state.fighters[1].health = 4;
    let after = run(state, [NO_INPUT, NO_INPUT], 2);
    expect(after.phase).toBe('roundEnd');
    expect(after.fighters.every((fighter) => fighter.action === 'ko')).toBe(true);
    expect(isNoManStanding(after)).toBe(true);
    while (after.phase !== 'matchEnd') after = stepMatch(after, [NO_INPUT, NO_INPUT]);
    expect(after.isDraw).toBe(true);
    expect(after.winner).toBeNull();
    expect(isNoManStanding(after)).toBe(true);
  });

  it('is never no man standing in a classic double KO', () => {
    const classic = skipIntro(createMatch({ fighterIds: ['mody', 'kejri'], seed: SEED }));
    classic.fighters[0].health = 0;
    classic.fighters[1].health = 0;
    expect(isNoManStanding(stepMatch(classic, [NO_INPUT, NO_INPUT]))).toBe(false);
  });
});

/** Offset in world units past the warning line for the foe: beyond punch reach, so a retreat roll cannot pass for heeding. */
const FOE_BEYOND_REACH = 330;

describe('the AI and the floor', () => {
  /** Ticks an AI of a tier takes to get from outside the line to inside it, with its foe far inside. */
  function ticksBackInside(tier: keyof typeof DIFFICULTIES, seed: number): number {
    let state = fight();
    const safe = safeRectAt(4);
    state.rules = { ...rulesOf(state), step: 4, safe, ticksToStep: NOMANS_STEP_TICKS };
    state.fighters[0].x = MIDDLE_X;
    state.fighters[0].z = MIDDLE_Z;
    state.fighters[1].x = 60;
    state.fighters[1].z = 60;
    let memory = createAiMemory(seed);
    for (let tick = 0; tick < 900; tick++) {
      const { x, z } = state.fighters[1];
      if (!isOutside(safe, x, z)) return tick;
      const decision = decideAi(state, 1, DIFFICULTIES[tier], memory);
      memory = decision.memory;
      state = stepMatch(state, [NO_INPUT, decision.input]);
    }
    return Number.POSITIVE_INFINITY;
  }

  it.each(['panchayat', 'mla', 'cm', 'pm'] as const)('%s walks back inside', (tier) => {
    expect(ticksBackInside(tier, 7)).toBeLessThan(300);
  });

  it('heeds the warning sooner on a high tier than a low one', () => {
    /** Ticks after the warning until the AI stands on the floor to come, on average over seeds. */
    const heedTicks = (tier: keyof typeof DIFFICULTIES): number => {
      let total = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        let state = fight();
        const safe = safeRectAt(4);
        const warning = safeRectAt(5);
        state.rules = { ...rulesOf(state), step: 4, safe, warning, ticksToStep: 240 };
        state.fighters[1].x = warning.maxX + 30;
        state.fighters[1].z = MIDDLE_Z;
        state.fighters[0].x = warning.maxX + FOE_BEYOND_REACH;
        state.fighters[0].z = MIDDLE_Z;
        let memory = createAiMemory(seed);
        let tick = 0;
        while (tick < 240 && isOutside(warning, state.fighters[1].x, state.fighters[1].z)) {
          const decision = decideAi(state, 1, DIFFICULTIES[tier], memory);
          memory = decision.memory;
          state = stepMatch(state, [NO_INPUT, decision.input]);
          tick += 1;
        }
        total += tick;
      }
      return total;
    };
    expect(heedTicks('pm')).toBeLessThan(heedTicks('panchayat'));
  });
});
