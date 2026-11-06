/**
 * Same-depth equivalence: while both fighters share a z, free movement must play exactly like the
 * side-view game. The inline numbers were recorded by running this file on the last commit before
 * depth existed, so any change here is a change to the game, not to the test.
 */

import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES } from '../../src/core/ai/difficulty';
import { SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const SPECIAL: InputFrame = { ...NO_INPUT, special: true };
const SUPER: InputFrame = { ...NO_INPUT, super: true };
const PARRY: InputFrame = { ...NO_INPUT, parry: true };
const RIGHT: InputFrame = { ...NO_INPUT, right: true };
const LEFT: InputFrame = { ...NO_INPUT, left: true };
const SCENE_TICKS = 120;
const LEFT_X = 500;
const RIGHT_X = 1100;
const WALL_X = 1560;

/** Scripted inputs of both fighters by tick since the scene began. */
type Script = (tick: number) => [InputFrame, InputFrame];

/** One line a scene is judged on: what landed and when, then health and x of both fighters at the end. */
type SceneResult = string;

/** Writes a scene's numbers as one line. */
function summarise(log: readonly string[], state: MatchState): SceneResult {
  const [first, second] = state.fighters;
  return `${log.join(', ')} | health ${first.health} ${second.health} | x ${first.x} ${second.x}`;
}

/** Fight with both meters full and no Firewall Patch shield, fighters at the given x positions. */
function placed(ids: [string, string], x0: number, x1: number): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ids, seed: SEED }));
  for (const fighter of state.fighters) {
    fighter.passive.shieldHp = 0;
    fighter.special = SPECIAL_MAX;
    fighter.super = SUPER_MAX;
  }
  state.fighters[0].x = x0;
  state.fighters[1].x = x1;
  state.fighters[0].facing = x0 < x1 ? 1 : -1;
  state.fighters[1].facing = x0 < x1 ? -1 : 1;
  return state;
}

/** Plays a scene and records every combat event with its tick. */
function play(start: MatchState, script: Script, ticks = SCENE_TICKS): SceneResult {
  let state = start;
  const log: string[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    state = stepMatch(state, script(tick));
    for (const event of state.events) {
      if (event.type === 'hit' || event.type === 'block') {
        log.push(`${tick} ${event.type} ${event.moveId} ${event.damage} at ${event.x}`);
      } else if (event.type === 'telegraph') {
        log.push(`${tick} zone ${event.x0}-${event.x1} ${event.activeTick}-${event.endTick}`);
      } else if (event.type === 'perfectBlock' || event.type === 'guardBreak') {
        log.push(`${tick} ${event.type}`);
      }
    }
  }
  return summarise(log, state);
}

/** Fighter 0 presses one button on the first tick and nothing else happens. */
function pressOnce(button: InputFrame): Script {
  return (tick) => [tick === 0 ? button : NO_INPUT, NO_INPUT];
}

/** Fighter 1 presses one button on the first tick and nothing else happens. */
function otherPressesOnce(button: InputFrame): Script {
  return (tick) => [NO_INPUT, tick === 0 ? button : NO_INPUT];
}

/** Presses a button sequence, each next press once the previous attack has connected. */
function playChain(start: MatchState, buttons: InputFrame[], ticks = SCENE_TICKS): SceneResult {
  let next = 1;
  let state = start;
  const inputs = (tick: number): [InputFrame, InputFrame] => {
    if (tick === 0) return [buttons[0] ?? NO_INPUT, NO_INPUT];
    const attack = state.fighters[0].attack;
    const pressed = state.fighters[0].previousInput;
    const button = buttons[next];
    if (attack?.connected === true && button !== undefined && !pressed.punch && !pressed.kick) {
      if (state.fighters[0].chain.length === next) {
        next += 1;
        return [button, NO_INPUT];
      }
    }
    return [NO_INPUT, NO_INPUT];
  };
  const log: string[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    state = stepMatch(state, inputs(tick));
    for (const event of state.events) {
      if (event.type === 'hit') log.push(`${tick} ${event.moveId} ${event.damage} at ${event.x}`);
    }
  }
  return summarise(log, state);
}

/** Plays one whole AI-versus-AI match and returns its result and final numbers. */
function aiMatch(ids: [string, string], seed: number): string {
  const params = DIFFICULTIES.cm;
  let state = createMatch({ fighterIds: ids, seed });
  let first = createAiMemory(seed);
  let second = createAiMemory(seed + 100);
  while (state.phase !== 'matchEnd') {
    const a = decideAi(state, 0, params, first);
    const b = decideAi(state, 1, params, second);
    first = a.memory;
    second = b.memory;
    state = stepMatch(state, [a.input, b.input]);
  }
  const [firstWins, secondWins] = state.roundWins;
  return `winner ${state.winner} tick ${state.tick} wins ${firstWins} ${secondWins} ${summarise([], state)}`;
}

describe('same depth equals the side view', () => {
  it('punch connects up to its reach edge and whiffs one unit past it', () => {
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 149), pressOnce(PUNCH)),
    ).toMatchInlineSnapshot(`"5 hit punch 40 at 649 | health 3000 2960 | x 500 670"`);
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 150), pressOnce(PUNCH)),
    ).toMatchInlineSnapshot(`" | health 3000 3000 | x 500 650"`);
    expect(
      play(placed(['mody', 'cyber'], RIGHT_X, RIGHT_X - 149), pressOnce(PUNCH)),
    ).toMatchInlineSnapshot(`"5 hit punch 40 at 951 | health 3000 2960 | x 1100 930"`);
  });

  it('kick connects up to its reach edge and whiffs one unit past it', () => {
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 169), pressOnce(KICK)),
    ).toMatchInlineSnapshot(`"8 hit kick 60 at 669 | health 3000 2940 | x 500 724"`);
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 170), pressOnce(KICK)),
    ).toMatchInlineSnapshot(`" | health 3000 3000 | x 500 670"`);
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 169), otherPressesOnce(KICK)),
    ).toMatchInlineSnapshot(`"8 hit kick 60 at 500 | health 2940 3000 | x 445 669"`);
  });

  it('chains land with the same damage, timing and positions', () => {
    const results = [80, 100, 120, 140].flatMap((gap) => [
      `gap ${gap}: ${playChain(placed(['mody', 'cyber'], LEFT_X, LEFT_X + gap), [PUNCH, PUNCH, KICK])}`,
      `gap ${gap}: ${playChain(placed(['cyber', 'mody'], RIGHT_X, RIGHT_X - gap), [KICK, PUNCH, PUNCH])}`,
    ]);
    expect(results).toMatchInlineSnapshot(`
      [
        "gap 80: 5 punch 40 at 580, 13 punch 42 at 624, 26 mody_finisher_a 121 at 690 | health 3000 2797 | x 613 861",
        "gap 80: 8 kick 60 at 1020, 17 punch 40 at 962, 25 punch 40 at 917 | health 3000 2860 | x 976 896",
        "gap 100: 5 punch 40 at 600, 13 punch 42 at 633, 26 mody_finisher_a 121 at 699 | health 3000 2797 | x 622 870",
        "gap 100: 8 kick 60 at 1000, 17 punch 40 at 946, 25 punch 40 at 905 | health 3000 2860 | x 964 884",
        "gap 120: 5 punch 40 at 620, 13 punch 42 at 642, 26 mody_finisher_a 121 at 708 | health 3000 2797 | x 631 879",
        "gap 120: 8 kick 60 at 980, 17 punch 40 at 926, 25 punch 40 at 894 | health 3000 2860 | x 953 873",
        "gap 140: 5 punch 40 at 640, 13 punch 42 at 661, 26 mody_finisher_a 121 at 716 | health 3000 2797 | x 639 887",
        "gap 140: 8 kick 60 at 960, 17 punch 40 at 906, 25 punch 40 at 883 | health 3000 2860 | x 942 862",
      ]
    `);
  });

  it('special and super land on the same floor span at the same tick', () => {
    expect(play(placed(['mody', 'cyber'], LEFT_X, 879), pressOnce(SPECIAL))).toMatchInlineSnapshot(
      `"0 zone 540-840 151-157, 30 hit mody_special 120 at 879 | health 3000 2880 | x 500 1015"`,
    );
    expect(play(placed(['mody', 'cyber'], LEFT_X, 880), pressOnce(SPECIAL))).toMatchInlineSnapshot(
      `"0 zone 540-840 151-157 | health 3000 3000 | x 500 880"`,
    );
    expect(play(placed(['mody', 'cyber'], RIGHT_X, 721), pressOnce(SPECIAL))).toMatchInlineSnapshot(
      `"0 zone 760-1060 151-157, 30 hit mody_special 120 at 721 | health 3000 2880 | x 1100 585"`,
    );
    expect(play(placed(['mody', 'cyber'], RIGHT_X, 720), pressOnce(SPECIAL))).toMatchInlineSnapshot(
      `"0 zone 760-1060 151-157 | health 3000 3000 | x 1100 720"`,
    );
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 639), pressOnce(SUPER)),
    ).toMatchInlineSnapshot(
      `"0 zone 400-1100 181-189, 60 hit mody_super 750 at 1139 | health 3000 2250 | x 500 1439"`,
    );
    expect(
      play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 640), pressOnce(SUPER)),
    ).toMatchInlineSnapshot(`"0 zone 400-1100 181-189 | health 3000 3000 | x 500 1140"`);
    expect(
      play(placed(['gavel', 'cyber'], RIGHT_X, 800), pressOnce(SPECIAL)),
    ).toMatchInlineSnapshot(
      `"0 zone 760-1040 155-161, 34 hit gavel_special 85 at 800 | health 3000 2915 | x 1100 664"`,
    );
  });

  it('a zone next to a wall behaves the same', () => {
    expect(play(placed(['mody', 'cyber'], 1500, WALL_X), pressOnce(SPECIAL))).toMatchInlineSnapshot(
      `"0 zone 1540-1600 151-157, 30 hit mody_special 120 at 1560 | health 3000 2880 | x 1480 1560"`,
    );
    expect(play(placed(['mody', 'cyber'], 60, 900), pressOnce(SUPER))).toMatchInlineSnapshot(
      `"0 zone 0-660 181-189 | health 3000 3000 | x 60 900"`,
    );
  });

  it('blocks, perfect blocks and guard breaks keep their numbers', () => {
    const held: Script = (tick) => [tick === 0 ? KICK : NO_INPUT, PARRY];
    expect(play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 120), held)).toMatchInlineSnapshot(
      `"8 perfectBlock | health 3000 3000 | x 500 620"`,
    );
    const timed: Script = (tick) => [tick === 0 ? PUNCH : NO_INPUT, tick >= 1 ? PARRY : NO_INPUT];
    expect(play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 120), timed)).toMatchInlineSnapshot(
      `"5 perfectBlock | health 3000 3000 | x 500 620"`,
    );
    const breaking: Script = (tick) => [tick === 0 ? SPECIAL : NO_INPUT, PARRY];
    expect(play(placed(['mody', 'cyber'], LEFT_X, 800), breaking)).toMatchInlineSnapshot(
      `"0 zone 540-840 151-157, 30 hit mody_special 120 at 800, 30 guardBreak | health 3000 2880 | x 500 936"`,
    );
  });

  it('knockback stops at the wall and travels the same distance in the open', () => {
    expect(play(placed(['mody', 'cyber'], 1470, 1550), pressOnce(PUNCH))).toMatchInlineSnapshot(
      `"5 hit punch 40 at 1550 | health 3000 2960 | x 1470 1560"`,
    );
    expect(play(placed(['mody', 'cyber'], 800, 900), pressOnce(KICK))).toMatchInlineSnapshot(
      `"8 hit kick 60 at 900 | health 3000 2940 | x 800 955"`,
    );
  });

  it('walking into each other separates with the same split', () => {
    const closing: Script = () => [RIGHT, LEFT];
    expect(play(placed(['mody', 'cyber'], LEFT_X, LEFT_X + 200), closing)).toMatchInlineSnapshot(
      `" | health 3000 3000 | x 560 640"`,
    );
    expect(play(placed(['gavel', 'rahool'], LEFT_X, LEFT_X + 201), closing)).toMatchInlineSnapshot(
      `" | health 3000 2700 | x 441 521"`,
    );
  });

  // The AI now walks in depth, so these matches no longer stay on one line. The numbers are
  // re-recorded as a regression snapshot of the 3D AI (Task 24); the same-depth guarantee itself
  // is covered by the scripted cases above.
  it('AI-versus-AI matches end with the recorded numbers of the 3D AI', () => {
    expect(aiMatch(['mody', 'cyber'], SEED)).toMatchInlineSnapshot(
      `"winner 0 tick 6652 wins 2 1  | health 1900 0 | x 71 40"`,
    );
    expect(aiMatch(['anna', 'tez'], SEED + 1)).toMatchInlineSnapshot(
      `"winner 1 tick 7066 wins 1 2  | health 0 1226 | x 916 643"`,
    );
    expect(aiMatch(['rahool', 'palti'], SEED + 2)).toMatchInlineSnapshot(
      `"winner 1 tick 6271 wins 1 2  | health 0 1015 | x 1122 920"`,
    );
  });
});
