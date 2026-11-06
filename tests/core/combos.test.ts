import { describe, expect, it } from 'vitest';
import { resolveChainMove } from '../../src/core/combos';
import { CHAIN_LENGTH, CHAIN_WINDOW_TICKS } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { MOVE_FEEL } from '../../src/core/data/moveFeel';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  type AttackButton,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { ROSTER_IDS, run, skipIntro } from './helpers';

const SEED = 42;
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const NEAR: [number, number] = [500, 560];
const FAR: [number, number] = [200, 1400];
const MAX_TICKS = 120;
const OPEN_CENTER = 800;
const MIN_GAP = 80;
const GAP_STEP = 10;
const PUNCH_MAX_GAP = 149;
const KICK_MAX_GAP = 169;
const HALF_WIDTH = 40;
const ARENA_RIGHT = 1600;
const FINISHER_HITSTUN = 30;
const PUNCH_FIRST_RECOVERY_FRAME = 8;
const PUNCH_HIT_TICK = 6;
const PUNCH_TICKS_TO_RECOVERY = 8;

/** Fresh fight with fighters placed at the given x positions. */
function placed([x0, x1]: [number, number]): MatchState {
  const base = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
  base.fighters[0].x = x0;
  base.fighters[1].x = x1;
  return base;
}

/** The input frame that presses one attack button. */
function frameFor(button: AttackButton): InputFrame {
  return button === 'punch' ? PUNCH : KICK;
}

/** Where a combo test puts the pair: attacker x, defender x and the attacker's facing. */
interface Placement {
  attackerX: number;
  defenderX: number;
}

/** Plays a button sequence in real physics, pressing each next button once after a connect. */
function playChain(
  buttons: AttackButton[],
  placement: Placement,
  attackerId = 'mody',
): { state: MatchState; moves: string[]; minGap: number } {
  const start = skipIntro(createMatch({ fighterIds: [attackerId, 'cyber'], seed: SEED }));
  start.fighters[0].x = placement.attackerX;
  start.fighters[1].x = placement.defenderX;
  start.fighters[0].facing = placement.defenderX > placement.attackerX ? 1 : -1;
  let state = stepMatch(start, [frameFor(buttons[0] as AttackButton), NO_INPUT]);
  const moves: string[] = [];
  let minGap = Number.POSITIVE_INFINITY;
  for (let tick = 0; tick < MAX_TICKS && moves.length < buttons.length; tick++) {
    const fighter = state.fighters[0];
    const nextButton = buttons[fighter.chain.length];
    const ready =
      fighter.attack?.connected === true &&
      fighter.bufferedButton === null &&
      nextButton !== undefined &&
      tick % 2 === 0;
    const input = ready && nextButton !== undefined ? frameFor(nextButton) : NO_INPUT;
    state = stepMatch(state, [input, NO_INPUT]);
    minGap = Math.min(minGap, Math.abs(state.fighters[0].x - state.fighters[1].x));
    for (const event of state.events) if (event.type === 'hit') moves.push(event.moveId);
  }
  return { state, moves, minGap };
}

/** Centre-of-arena placement with the attacker on the left or right of the defender. */
function inOpenSpace(gap: number, side: 'left' | 'right'): Placement {
  const sign = side === 'left' ? 1 : -1;
  return { attackerX: OPEN_CENTER - (sign * gap) / 2, defenderX: OPEN_CENTER + (sign * gap) / 2 };
}

describe('finisher data', () => {
  it.each(ROSTER_IDS)('defines %s finishers with the specified values', (id) => {
    const feel = MOVE_FEEL[id];
    for (const combo of getFighterDef(id).combos) {
      expect(getMove(combo.finisherMoveId)).toMatchObject({
        kind: 'finisher',
        hitstun: FINISHER_HITSTUN,
        blockstun: 20,
        knockback: 18,
        guardBreak: true,
        startup: feel?.finisherStartup ?? 10,
        active: 4,
        recovery: 16,
        reach: feel?.finisherReach ?? 140,
      });
      expect(combo.finisherMoveId.startsWith(`${id}_`)).toBe(true);
      expect(getMove(combo.finisherMoveId).damage).toBeGreaterThan(getMove('kick').damage);
    }
  });
});

describe('resolveChainMove', () => {
  const mody = getFighterDef('mody');
  it.each([
    [['punch', 'punch'], 'kick', mody.combos[0].finisherMoveId],
    [['kick', 'punch'], 'kick', mody.combos[1].finisherMoveId],
    [['punch', 'kick'], 'punch', 'punch'],
    [['punch'], 'kick', 'kick'],
    [[], 'punch', 'punch'],
  ] as [AttackButton[], AttackButton, string][])(
    'chain %j then %s gives %s',
    (chain, next, expected) => {
      expect(resolveChainMove(mody, chain, next)).toBe(expected);
    },
  );

  it('gives the two mody finishers different ids', () => {
    expect(mody.combos[0].finisherMoveId).not.toBe(mody.combos[1].finisherMoveId);
  });
});

describe('chain cancel', () => {
  it('cancels a connected punch into the next hit during recovery', () => {
    let state = run(stepMatch(placed(NEAR), [PUNCH, NO_INPUT]), IDLE, PUNCH_TICKS_TO_RECOVERY);
    expect(state.fighters[0].attack?.connected).toBe(true);
    expect(state.fighters[0].attack?.frame).toBe(PUNCH_FIRST_RECOVERY_FRAME);
    state = stepMatch(state, [PUNCH, NO_INPUT]);
    expect(state.fighters[0].chain).toEqual(['punch', 'punch']);
    expect(state.fighters[0].attack?.frame).toBe(0);
  });

  it('buffers a press made in active frames and starts it on the first recovery frame', () => {
    let state = run(stepMatch(placed(NEAR), [PUNCH, NO_INPUT]), IDLE, PUNCH_HIT_TICK - 1);
    expect(state.fighters[0].attack?.connected).toBe(true);
    state = stepMatch(state, [PUNCH, NO_INPUT]);
    expect(state.fighters[0].attack?.frame).toBe(PUNCH_HIT_TICK);
    expect(state.fighters[0].chain).toEqual(['punch']);
    state = stepMatch(state, IDLE);
    expect(state.fighters[0].attack?.frame).toBe(PUNCH_HIT_TICK + 1);
    state = stepMatch(state, IDLE);
    expect(state.fighters[0].attack?.frame).toBe(0);
    expect(state.fighters[0].chain).toEqual(['punch', 'punch']);
  });

  it('does not chain after a whiff and clears the chain when the attack ends', () => {
    let state = run(stepMatch(placed(FAR), [PUNCH, NO_INPUT]), IDLE, PUNCH_TICKS_TO_RECOVERY);
    state = stepMatch(state, [PUNCH, NO_INPUT]);
    expect(state.fighters[0].attack?.frame).toBe(PUNCH_FIRST_RECOVERY_FRAME + 1);
    expect(state.fighters[0].chain).toEqual(['punch']);
    state = run(state, IDLE, MAX_TICKS);
    expect(state.fighters[0].attack).toBeNull();
    expect(state.fighters[0].chain).toEqual([]);
  });

  it.each([
    [['punch', 'punch', 'kick'], 'mody_finisher_a'],
    [['kick', 'punch', 'kick'], 'mody_finisher_b'],
    [['punch', 'kick', 'punch'], 'punch'],
  ] as [AttackButton[], string][])('plays %j into %s as the third hit', (buttons, third) => {
    const { moves } = playChain(buttons, { attackerX: 500, defenderX: 570 });
    expect(moves).toEqual([buttons[0], buttons[1], third]);
  });

  it('clears the chain after the third hit ends', () => {
    const { state } = playChain(['punch', 'punch', 'kick'], { attackerX: 500, defenderX: 570 });
    expect(state.fighters[0].chain.length).toBe(CHAIN_LENGTH);
    expect(run(state, IDLE, MAX_TICKS).fighters[0].chain).toEqual([]);
  });

  it('clears the chain after the window of idle ticks', () => {
    let state = run(stepMatch(placed(NEAR), [PUNCH, NO_INPUT]), IDLE, PUNCH_HIT_TICK);
    while (state.fighters[0].attack !== null) state = stepMatch(state, IDLE);
    expect(state.fighters[0].chain).toEqual(['punch']);
    state = run(state, IDLE, CHAIN_WINDOW_TICKS - 1);
    expect(state.fighters[0].chain).toEqual(['punch']);
    state = stepMatch(state, IDLE);
    expect(state.fighters[0].chain).toEqual([]);
  });

  it('clears the chain of a fighter who is hit', () => {
    const state = run(stepMatch(placed(NEAR), [PUNCH, PUNCH]), IDLE, PUNCH_HIT_TICK);
    expect(state.fighters[0].chain).toEqual([]);
    expect(state.fighters[1].chain).toEqual([]);
  });
});

describe('combo hits', () => {
  it('counts connected hits and resets when the defender leaves hitstun', () => {
    const { state } = playChain(['punch', 'punch', 'kick'], { attackerX: 500, defenderX: 570 });
    expect(state.fighters[0].comboHits).toBe(CHAIN_LENGTH);
    expect(state.fighters[1].action).toBe('hitstun');
    const mid = run(state, IDLE, FINISHER_HITSTUN - 1);
    expect(mid.fighters[0].comboHits).toBe(CHAIN_LENGTH);
    expect(stepMatch(mid, IDLE).fighters[0].comboHits).toBe(0);
  });
});

/** Gaps to try for an opener: 80 up by 10, then the exact maximum connecting gap. */
function gapsUpTo(maxGap: number): number[] {
  const gaps: number[] = [];
  for (let gap = MIN_GAP; gap < maxGap; gap += GAP_STEP) gaps.push(gap);
  return [...gaps, maxGap];
}

/** Every fighter's two signature sequences with the finisher each one must land. */
const SIGNATURES: [string, AttackButton[], string][] = ROSTER_IDS.flatMap((id) =>
  getFighterDef(id).combos.map(
    (combo) => [id, [...combo.sequence], combo.finisherMoveId] as [string, AttackButton[], string],
  ),
);

describe('signature combos in real physics', () => {
  describe.each(SIGNATURES)('%s %j', (fighterId, buttons, finisherId) => {
    const maxGap = buttons[0] === 'punch' ? PUNCH_MAX_GAP : KICK_MAX_GAP;
    it.each(
      gapsUpTo(maxGap).flatMap((gap) => [
        [gap, 'left'],
        [gap, 'right'],
      ]) as [number, 'left' | 'right'][],
    )('lands all three hits from gap %i with the attacker on the %s', (gap, side) => {
      const { moves, minGap } = playChain(buttons, inOpenSpace(gap, side), fighterId);
      expect(moves).toEqual([buttons[0], buttons[1], finisherId]);
      expect(minGap).toBeGreaterThanOrEqual(2 * HALF_WIDTH);
    });
  });

  it('lands against a cornered defender without overlap or leaving the arena', () => {
    const cornered: Placement = { attackerX: HALF_WIDTH + MIN_GAP, defenderX: HALF_WIDTH };
    const { state, moves, minGap } = playChain(['punch', 'punch', 'kick'], cornered);
    expect(moves).toEqual(['punch', 'punch', 'mody_finisher_a']);
    expect(minGap).toBeGreaterThanOrEqual(2 * HALF_WIDTH);
    for (const fighter of state.fighters) {
      expect(fighter.x).toBeGreaterThanOrEqual(HALF_WIDTH);
      expect(fighter.x).toBeLessThanOrEqual(ARENA_RIGHT - HALF_WIDTH);
    }
  });
});
