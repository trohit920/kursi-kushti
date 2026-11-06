/** How late a walker can still step out of each attacker's special sideways (rulings R35, R40). */

import { describe, expect, it } from 'vitest';
import { SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type FighterDef, type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { ROSTER_IDS, skipIntro } from './helpers';

const SEED = 42;
const SPECIAL: InputFrame = { ...NO_INPUT, special: true };
const DOWN: InputFrame = { ...NO_INPUT, down: true };
const HEALTH = 3000;
const MAX_DELAY = 45;
const ATTACKER_X = 500;
/** A 200 ms human reaction, in ticks. */
const REACTION_TICKS = 12;
const NORMAL_WALK = 6;
/** Walking 95 units takes 16 steps at speed 6, so anything of startup 28 or more allows a reaction. */
const REACTABLE_STARTUP = 28;

/** Latest escaping start for walk speeds 5, 6 and 7, for every attacker; measured, then pinned. */
const LATEST_ESCAPE: Readonly<Record<string, readonly [number, number, number]>> = {
  mody: [12, 15, 17],
  shaw: [12, 15, 17],
  rahool: [8, 11, 13],
  gavel: [16, 19, 21],
  akhil: [14, 17, 19],
  kejri: [12, 15, 17],
  cockroach: [16, 19, 21],
  tez: [10, 13, 15],
  palti: [10, 13, 15],
  maya: [12, 15, 17],
  cyber: [12, 15, 17],
  ribbon: [12, 15, 17],
  camera: [14, 17, 19],
  anna: [12, 15, 17],
};
const WALK_SPEEDS: readonly [number, number, number] = [5, 6, 7];
const EARLY_SUPER_DELAY = 20;
const LATE_SUPER_DELAY = 45;

/** Fighters on the middle line, the defender on the middle of the zone, with a given walk speed. */
function setup(attacker: string, walkSpeed: number): MatchState {
  const defenderId = attacker === 'cyber' ? 'mody' : 'cyber';
  const defender: FighterDef = { ...getFighterDef(defenderId), walkSpeed };
  const defs: [FighterDef, FighterDef] = [getFighterDef(attacker), defender];
  const state = skipIntro(createMatch({ fighterIds: [attacker, defenderId], seed: SEED, defs }));
  const zone = getMove(`${attacker}_special`).zone;
  if (zone === null) throw new RangeError(`${attacker} has a special with no zone`);
  state.fighters[0].special = SPECIAL_MAX;
  for (const fighter of state.fighters) fighter.passive.shieldHp = 0;
  state.fighters[0].x = ATTACKER_X;
  state.fighters[1].x = ATTACKER_X + zone.offset + Math.trunc(zone.width / 2);
  return state;
}

/** True when a defender who starts walking sideways `delay` ticks after the press is not hit. */
function escapes(attacker: string, walkSpeed: number, delay: number): boolean {
  const move = getMove(`${attacker}_special`);
  let state = setup(attacker, walkSpeed);
  const health = state.fighters[1].health;
  for (let tick = 0; tick < move.startup + move.active + 2; tick++) {
    state = stepMatch(state, [tick === 0 ? SPECIAL : NO_INPUT, tick >= delay ? DOWN : NO_INPUT]);
  }
  return state.fighters[1].health === health;
}

/** Largest reaction delay in ticks after which a straight sideways walk still escapes. */
function latestEscape(attacker: string, walkSpeed: number): number {
  let latest = -1;
  for (let delay = 0; delay <= MAX_DELAY; delay++) {
    if (escapes(attacker, walkSpeed, delay)) latest = delay;
  }
  return latest;
}

describe('walking out of a special sideways', () => {
  it.each(ROSTER_IDS)('matches the pinned table for %s at walks 5, 6 and 7', (attacker) => {
    const pinned = LATEST_ESCAPE[attacker];
    if (pinned === undefined) throw new RangeError(`no row for ${attacker}`);
    expect(WALK_SPEEDS.map((walk) => latestEscape(attacker, walk))).toEqual([...pinned]);
    WALK_SPEEDS.forEach((walk, index) => {
      const latest = pinned[index] ?? 0;
      expect(escapes(attacker, walk, latest)).toBe(true);
      expect(escapes(attacker, walk, latest + 1)).toBe(false);
    });
  });

  it('lets a normal walker react to any special of startup 28 or more (R40)', () => {
    for (const attacker of ROSTER_IDS) {
      if (getMove(`${attacker}_special`).startup < REACTABLE_STARTUP) continue;
      expect(latestEscape(attacker, NORMAL_WALK)).toBeGreaterThanOrEqual(REACTION_TICKS);
    }
  });

  it('needs a much earlier start against a super, whose box is wider', () => {
    const superMove = getMove('mody_super');
    const healthAfter = (delay: number): number => {
      let state = setup('mody', NORMAL_WALK);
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
