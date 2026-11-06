/** How late a normal walker can still step out of a special's floor box sideways (ruling R35). */

import { describe, expect, it } from 'vitest';
import { SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type FighterDef, type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { skipIntro } from './helpers';

const SEED = 42;
const SPECIAL: InputFrame = { ...NO_INPUT, special: true };
const DOWN: InputFrame = { ...NO_INPUT, down: true };
const HEALTH = 3000;
const SPECIAL_ID = 'mody_special';
const MAX_DELAY = 40;
const EARLY_SUPER_DELAY = 20;
const LATE_SUPER_DELAY = 45;

/** Fighters face each other on the middle line; the defender has the given walk speed. */
function setup(walkSpeed: number): MatchState {
  const defender: FighterDef = { ...getFighterDef('cyber'), walkSpeed };
  const defs: [FighterDef, FighterDef] = [getFighterDef('mody'), defender];
  const state = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED, defs }));
  state.fighters[0].special = SPECIAL_MAX;
  for (const fighter of state.fighters) fighter.passive.shieldHp = 0;
  state.fighters[0].x = 500;
  state.fighters[1].x = 800;
  return state;
}

/** True when a defender who starts walking sideways `delay` ticks after the press is not hit. */
function escapes(walkSpeed: number, delay: number): boolean {
  const move = getMove(SPECIAL_ID);
  let state = setup(walkSpeed);
  for (let tick = 0; tick < move.startup + move.active + 2; tick++) {
    state = stepMatch(state, [tick === 0 ? SPECIAL : NO_INPUT, tick >= delay ? DOWN : NO_INPUT]);
  }
  return state.fighters[1].health === HEALTH;
}

/** Largest reaction delay in ticks after which a straight sideways walk still escapes. */
function latestEscape(walkSpeed: number): number {
  let latest = -1;
  for (let delay = 0; delay <= MAX_DELAY; delay++) if (escapes(walkSpeed, delay)) latest = delay;
  return latest;
}

describe('walking out of a special sideways', () => {
  it.each([
    [5, 8],
    [6, 11],
    [7, 14],
  ])(
    'lets a speed %i defender escape a startup 30 special up to %i ticks after the press',
    (speed, latest) => {
      expect(getMove(SPECIAL_ID).startup).toBe(30);
      expect(latestEscape(speed)).toBe(latest);
      expect(escapes(speed, latest)).toBe(true);
      expect(escapes(speed, latest + 1)).toBe(false);
    },
  );

  it('needs a much earlier start against a super, whose box is wider', () => {
    const superMove = getMove('mody_super');
    const healthAfter = (delay: number): number => {
      let state = setup(6);
      state.fighters[0].super = SUPER_MAX;
      for (let tick = 0; tick < superMove.startup + superMove.active + 2; tick++) {
        const press: InputFrame = tick === 0 ? { ...NO_INPUT, super: true } : NO_INPUT;
        state = stepMatch(state, [press, tick >= delay ? DOWN : NO_INPUT]);
      }
      return state.fighters[1].health;
    };
    expect(healthAfter(EARLY_SUPER_DELAY)).toBe(HEALTH);
    expect(healthAfter(LATE_SUPER_DELAY)).toBeLessThan(HEALTH);
  });
});
