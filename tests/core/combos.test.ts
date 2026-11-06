import { describe, expect, it } from 'vitest';
import { resolveChainMove } from '../../src/core/combos';
import { CHAIN_WINDOW_TICKS } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  type AttackButton,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { run, skipIntro } from './helpers';

const SEED = 42;
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const NEAR: [number, number] = [500, 560];
const FAR: [number, number] = [200, 1400];
const MAX_TICKS = 120;
const FINISHER_HITSTUN = 30;
const FINISHER_DAMAGE = 110;
const PUNCH_FIRST_RECOVERY_FRAME = 8;
const PUNCH_HIT_TICK = 6;
const PUNCH_TICKS_TO_RECOVERY = 8;
const CHAIN_LENGTH = 3;
const DEFENDER_GAP = 70;

/** Fresh fight with fighters placed at the given x positions. */
function placed([x0, x1]: [number, number]): MatchState {
  const base = skipIntro(createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: SEED }));
  base.fighters[0].x = x0;
  base.fighters[1].x = x1;
  return base;
}

/** The input frame that presses one attack button. */
function frameFor(button: AttackButton): InputFrame {
  return button === 'punch' ? PUNCH : KICK;
}

/** Plays a button sequence with the defender held in reach, pressing each next button once. */
function playChain(buttons: AttackButton[]): { state: MatchState; moves: string[] } {
  let state = stepMatch(placed(NEAR), [frameFor(buttons[0] as AttackButton), NO_INPUT]);
  const moves: string[] = [];
  for (let tick = 0; tick < MAX_TICKS && moves.length < buttons.length; tick++) {
    const fighter = state.fighters[0];
    const nextButton = buttons[fighter.chain.length];
    const ready =
      fighter.attack?.connected === true &&
      fighter.bufferedButton === null &&
      nextButton !== undefined &&
      tick % 2 === 0;
    const input = ready && nextButton !== undefined ? frameFor(nextButton) : NO_INPUT;
    state.fighters[1].x = fighter.x + DEFENDER_GAP;
    state.fighters[1].knockbackX = 0;
    state = stepMatch(state, [input, NO_INPUT]);
    for (const event of state.events) if (event.type === 'hit') moves.push(event.moveId);
  }
  return { state, moves };
}

describe('finisher data', () => {
  it.each(['bhashan', 'dashboard'])('defines %s finishers with the specified values', (id) => {
    for (const combo of getFighterDef(id).combos) {
      expect(getMove(combo.finisherMoveId)).toMatchObject({
        kind: 'finisher',
        damage: FINISHER_DAMAGE,
        hitstun: FINISHER_HITSTUN,
        blockstun: 20,
        knockback: 18,
        guardBreak: true,
        startup: 10,
        active: 4,
        recovery: 16,
        reach: 140,
      });
      expect(combo.finisherMoveId.startsWith(`${id}_`)).toBe(true);
    }
  });
});

describe('resolveChainMove', () => {
  const bhashan = getFighterDef('bhashan');
  it.each([
    [['punch', 'punch'], 'kick', bhashan.combos[0].finisherMoveId],
    [['kick', 'punch'], 'kick', bhashan.combos[1].finisherMoveId],
    [['punch', 'kick'], 'punch', 'punch'],
    [['punch'], 'kick', 'kick'],
    [[], 'punch', 'punch'],
  ] as [AttackButton[], AttackButton, string][])(
    'chain %j then %s gives %s',
    (chain, next, expected) => {
      expect(resolveChainMove(bhashan, chain, next)).toBe(expected);
    },
  );

  it('gives the two bhashan finishers different ids', () => {
    expect(bhashan.combos[0].finisherMoveId).not.toBe(bhashan.combos[1].finisherMoveId);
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
    [['punch', 'punch', 'kick'], 'bhashan_finisher_a'],
    [['kick', 'punch', 'kick'], 'bhashan_finisher_b'],
    [['punch', 'kick', 'punch'], 'punch'],
  ] as [AttackButton[], string][])('plays %j into %s as the third hit', (buttons, third) => {
    const { moves } = playChain(buttons);
    expect(moves).toEqual([buttons[0], buttons[1], third]);
  });

  it('clears the chain after the third hit ends', () => {
    const { state } = playChain(['punch', 'punch', 'kick']);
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
    const { state } = playChain(['punch', 'punch', 'kick']);
    expect(state.fighters[0].comboHits).toBe(CHAIN_LENGTH);
    expect(state.fighters[1].action).toBe('hitstun');
    const mid = run(state, IDLE, FINISHER_HITSTUN - 1);
    expect(mid.fighters[0].comboHits).toBe(CHAIN_LENGTH);
    expect(stepMatch(mid, IDLE).fighters[0].comboHits).toBe(0);
  });
});
