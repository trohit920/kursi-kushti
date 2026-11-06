import { describe, expect, it } from 'vitest';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { createMatch } from '../../src/core/match';
import type { GameEvent, MatchState } from '../../src/core/types';
import { calloutsForEvents } from '../../src/ui/eventCallouts';

const BHASHAN = getFighterDef('bhashan');
const DASHBOARD = getFighterDef('dashboard');

/** Builds a fresh match, optionally with a combo count on one fighter. */
function matchWith(side?: 0 | 1, comboHits = 0): MatchState {
  const state = structuredClone(createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: 1 }));
  if (side !== undefined) state.fighters[side].comboHits = comboHits;
  return state;
}

/** A landed hit event for the given attacker. */
function hitBy(attacker: 0 | 1): GameEvent {
  return {
    type: 'hit',
    attacker,
    defender: attacker === 0 ? 1 : 0,
    moveId: 'punch',
    damage: 40,
    x: 800,
    y: 110,
    blocked: false,
  };
}

describe('calloutsForEvents', () => {
  it('shows the special name when a special starts', () => {
    const [callout] = calloutsForEvents([{ type: 'specialStart', fighter: 0 }], matchWith());
    expect(callout).toEqual({
      kind: 'move',
      side: 0,
      text: getMove(BHASHAN.specialMoveId).name.toUpperCase(),
    });
  });

  it('shows the super name of the fighter that started it', () => {
    const [callout] = calloutsForEvents([{ type: 'superStart', fighter: 1 }], matchWith());
    expect(callout?.text).toBe(getMove(DASHBOARD.superMoveId).name.toUpperCase());
    expect(callout?.side).toBe(1);
  });

  it('shows PERFECT! on the defender side and GUARD BREAK! on a guard break', () => {
    const callouts = calloutsForEvents(
      [
        { type: 'perfectBlock', defender: 1 },
        { type: 'guardBreak', defender: 0 },
      ],
      matchWith(),
    );
    expect(callouts.map((callout) => [callout.text, callout.side])).toEqual([
      ['PERFECT!', 1],
      ['GUARD BREAK!', 0],
    ]);
  });

  it.each([
    [1, null],
    [2, null],
    [3, '3 HIT COMBO'],
    [5, '5 HIT COMBO'],
  ])('a hit leaving %i combo hits gives %s', (hits, text) => {
    const callouts = calloutsForEvents([hitBy(0)], matchWith(0, hits));
    expect(callouts.map((callout) => callout.text)).toEqual(text === null ? [] : [text]);
  });

  it('gives no callout for events that carry none', () => {
    const events: GameEvent[] = [{ type: 'roundStart' }, { type: 'ko', fighter: 0 }];
    expect(calloutsForEvents(events, matchWith())).toEqual([]);
  });
});
