/** Test helpers: deep freezing and repeated stepping of a match. */

import { INTRO_TICKS } from '../../src/core/constants';
import { stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';

/** Recursively freezes a value so any mutation attempt throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Steps a match n times with the same inputs each tick. */
export function run(state: MatchState, inputs: [InputFrame, InputFrame], n: number): MatchState {
  let current = state;
  for (let i = 0; i < n; i++) current = stepMatch(current, inputs);
  return current;
}

/** Steps a fresh match through its intro so it starts in the fight phase. */
export function skipIntro(state: MatchState): MatchState {
  return run(state, [NO_INPUT, NO_INPUT], INTRO_TICKS);
}

/** Ids of all 14 fighters, in roster order. */
export const ROSTER_IDS: readonly string[] = [
  'mody',
  'shaw',
  'rahool',
  'khargosh',
  'akhil',
  'kejri',
  'cockroach',
  'tez',
  'palti',
  'maya',
  'cyber',
  'autobhau',
  'camera',
  'anna',
];

/** Party each fighter belongs to; two fighters from one party share a key. */
export const PARTY_OF: Readonly<Record<string, string>> = {
  mody: 'orange',
  shaw: 'orange',
  rahool: 'lightBlue',
  khargosh: 'lightBlue',
  akhil: 'redGreen',
  kejri: 'skyBlue',
  cockroach: 'brown',
  tez: 'rjd',
  palti: 'jdu',
  maya: 'blue',
  cyber: 'yellow',
  autobhau: 'senaOrange',
  camera: 'senaDark',
  anna: 'blackRed',
};
