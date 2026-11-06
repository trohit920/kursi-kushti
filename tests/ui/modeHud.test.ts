import { describe, expect, it } from 'vitest';
import { MODE_TICK_LIMIT, ROUND_TICKS } from '../../src/core/constants';
import { createMatch } from '../../src/core/match';
import { LASTMAN_COUNT_TICKS, LASTMAN_RISE_PRESSES } from '../../src/core/modes/lastMan';
import type { LastManSide } from '../../src/core/modes/modeTypes';
import { NOMANS_WARNING_TICKS, safeRectAt } from '../../src/core/modes/noMans';
import { ITEM_HITS } from '../../src/core/modes/tlc';
import type { MatchState } from '../../src/core/types';
import { eventCalloutFor } from '../../src/ui/eventCallouts';
import { calloutFor } from '../../src/ui/hud';
import { setHidden } from '../../src/ui/hudModel';
import { countPanelView, modeHudModel } from '../../src/ui/modeHud';

/** A match of a mode in the fight phase. */
function fight(rules: 'classic' | 'lastman' | 'nomans' | 'tlc'): MatchState {
  return { ...createMatch({ fighterIds: ['mody', 'kejri'], seed: 1, rules }), phase: 'fight' };
}

const STANDING: LastManSide = {
  falls: 0,
  countTicks: 0,
  downTicks: 0,
  presses: 0,
  riseTicks: 0,
  graceTicks: 0,
};

/** A last man fight with the second fighter down on some fall. */
function downed(side: Partial<LastManSide>): MatchState {
  const state = fight('lastman');
  state.fighters[1].action = 'ko';
  return {
    ...state,
    rules: { kind: 'lastman', sides: [STANDING, { ...STANDING, ...side }] },
  };
}

describe('modeHudModel', () => {
  it('leaves classic exactly as it was: the timer on and nothing added', () => {
    expect(modeHudModel(fight('classic'))).toEqual({
      showTimer: true,
      counts: [null, null],
      lines: ['', ''],
      banner: null,
    });
  });

  it.each(['lastman', 'nomans', 'tlc'] as const)('%s has no timer', (rules) => {
    expect(modeHudModel(fight(rules)).showTimer).toBe(false);
  });

  it('shows the count in whole seconds with the mash progress', () => {
    const model = modeHudModel(
      downed({ falls: 1, countTicks: LASTMAN_COUNT_TICKS - 1, downTicks: 1, presses: 6 }),
    );
    expect(model.counts[0]).toBeNull();
    expect(model.counts[1]).toEqual({
      seconds: 10,
      mashPct: Math.trunc((6 * 100) / (LASTMAN_RISE_PRESSES[0] ?? 1)),
      final: false,
    });
    expect(model.lines).toEqual(['', 'Falls 1 of 4']);
  });

  it('marks the fourth fall as the final count, with no mash bar to fill', () => {
    const model = modeHudModel(downed({ falls: 4, countTicks: 300, downTicks: 300, presses: 50 }));
    expect(model.counts[1]).toEqual({ seconds: 5, mashPct: 0, final: true });
  });

  it('hides the count once the fighter is getting up', () => {
    const model = modeHudModel(downed({ falls: 2, countTicks: 200, riseTicks: 10 }));
    expect(model.counts[1]).toBeNull();
  });

  it('warns of the shrink with the seconds left, and flags who is outside', () => {
    const state = fight('nomans');
    const safe = safeRectAt(2);
    state.rules = {
      kind: 'nomans',
      step: 2,
      safe,
      warning: safeRectAt(3),
      ticksToStep: NOMANS_WARNING_TICKS,
    };
    state.fighters[0].x = safe.minX - 10;
    state.fighters[1].x = 800;
    const model = modeHudModel(state);
    expect(model.banner).toBe('Floor shrinks in 4');
    expect(model.lines).toEqual(['Outside the line!', '']);
  });

  it('shows no banner between shrinks', () => {
    expect(modeHudModel(fight('nomans')).banner).toBeNull();
  });

  it('shows a held item with its hits left', () => {
    const state = fight('tlc');
    state.rules = {
      kind: 'tlc',
      items: [],
      held: [
        { kind: 'chair', hitsLeft: ITEM_HITS },
        { kind: 'ladder', hitsLeft: 1 },
      ],
      ticksToSpawn: 100,
      nextItemId: 1,
    };
    expect(modeHudModel(state).lines).toEqual(['Chair x3', 'Ladder x1']);
  });
});

describe('countPanelView', () => {
  it('shows the seconds, the call to mash and the bar', () => {
    expect(countPanelView({ seconds: 7, mashPct: 40, final: false })).toEqual({
      number: '7',
      label: 'MASH!',
      fillScale: 0.4,
      showTrack: true,
      final: false,
    });
  });

  it('shows the final count with no bar to fill', () => {
    expect(countPanelView({ seconds: 3, mashPct: 0, final: true })).toEqual({
      number: '3',
      label: 'FINAL COUNT',
      fillScale: 0,
      showTrack: false,
      final: true,
    });
  });

  it('fills the bar at 100 percent', () => {
    expect(countPanelView({ seconds: 1, mashPct: 100, final: false }).fillScale).toBe(1);
  });
});

describe('calloutFor in the modes', () => {
  it('shows FIGHT! at the start of a mode fight, not after', () => {
    const state = fight('tlc');
    expect(calloutFor({ ...state, roundTicksLeft: MODE_TICK_LIMIT })).toBe('FIGHT!');
    expect(calloutFor({ ...state, roundTicksLeft: MODE_TICK_LIMIT - 500 })).toBeNull();
    expect(calloutFor({ ...fight('classic'), roundTicksLeft: ROUND_TICKS })).toBe('FIGHT!');
  });

  it('titles a double KO in No Man Standing', () => {
    const state: MatchState = { ...fight('nomans'), phase: 'roundEnd' };
    state.fighters[0].action = 'ko';
    state.fighters[1].action = 'ko';
    state.fighters[0].health = 0;
    state.fighters[1].health = 0;
    expect(calloutFor(state)).toBe('NO MAN STANDING');
  });

  it('calls a count out, and a double count out, in Last Man Standing', () => {
    const single: MatchState = { ...fight('lastman'), phase: 'roundEnd' };
    single.fighters[1].action = 'ko';
    expect(calloutFor(single)).toBe('COUNT OUT!');
    const double: MatchState = { ...fight('lastman'), phase: 'roundEnd' };
    double.fighters[0].action = 'ko';
    double.fighters[1].action = 'ko';
    expect(calloutFor(double)).toBe('DOUBLE COUNT OUT!');
  });
});

describe('event callouts of the modes', () => {
  const state = fight('tlc');

  it.each([
    [{ type: 'itemPickup', fighter: 0, item: 'chair' }, 'CHAIR!'],
    [{ type: 'itemPickup', fighter: 1, item: 'ladder' }, 'LADDER!'],
    [{ type: 'tableBreak', fighter: 1, x: 1, z: 2, damage: 100 }, 'THROUGH THE TABLE!'],
    [{ type: 'fighterRise', fighter: 0, health: 900 }, 'BACK UP!'],
  ] as const)('names %o', (event, text) => {
    expect(eventCalloutFor(event, state)?.text).toBe(text);
  });
});

describe('the timer node', () => {
  it.each(['lastman', 'nomans', 'tlc'] as const)(
    'is hidden in %s from the first frame',
    (rules) => {
      const timer = { hidden: false };
      setHidden(timer, !modeHudModel(fight(rules)).showTimer);
      expect(timer.hidden).toBe(true);
    },
  );

  it('shows in classic, and writes only on a change', () => {
    let writes = 0;
    const timer = {
      get hidden() {
        return true;
      },
      set hidden(_value: boolean) {
        writes += 1;
      },
    };
    setHidden(timer, true);
    expect(writes).toBe(0);
    setHidden(timer, !modeHudModel(fight('classic')).showTimer);
    expect(writes).toBe(1);
  });
});
