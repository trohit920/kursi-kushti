import { describe, expect, it } from 'vitest';
import {
  MAX_HEALTH,
  ROLL_MAX_STACKS,
  ROUND_TICKS,
  SHIELD_HP,
  SPECIAL_MAX,
  SUPER_MAX,
} from '../../src/core/constants';
import { createMatch } from '../../src/core/match';
import type { MatchState } from '../../src/core/types';
import { hudModel } from '../../src/ui/hudModel';

/** Builds a fresh Bhashan-vs-Dashboard match and applies a change to a copy of it. */
function matchWith(change: (state: MatchState) => void): MatchState {
  const state = structuredClone(createMatch({ fighterIds: ['bhashan', 'dashboard'], seed: 1 }));
  change(state);
  return state;
}

describe('hudModel percentages', () => {
  it.each([
    [MAX_HEALTH, 100],
    [MAX_HEALTH / 2, 50],
    [MAX_HEALTH / 3, 33],
    [1, 0],
    [0, 0],
    [-40, 0],
    [MAX_HEALTH * 1.5, 100],
  ])('shows %i health as %i percent', (health, percent) => {
    const model = hudModel(
      matchWith((state) => {
        state.fighters[0].health = health;
      }),
    );
    expect(model.fighters[0].healthPct).toBe(percent);
  });

  it.each([
    [0, 0],
    [600, 50],
    [SPECIAL_MAX, 100],
    [SPECIAL_MAX * 2, 100],
    [-5, 0],
  ])('shows %i special meter as %i percent', (meter, percent) => {
    const model = hudModel(
      matchWith((state) => {
        state.fighters[0].special = meter;
      }),
    );
    expect(model.fighters[0].specialPct).toBe(percent);
  });

  it.each([
    [0, 0],
    [SUPER_MAX / 4, 25],
    [SUPER_MAX, 100],
    [SUPER_MAX + 300, 100],
  ])('shows %i super meter as %i percent', (meter, percent) => {
    const model = hudModel(
      matchWith((state) => {
        state.fighters[1].super = meter;
      }),
    );
    expect(model.fighters[1].superPct).toBe(percent);
  });
});

describe('hudModel readiness', () => {
  it('is special ready exactly at the full meter', () => {
    const ready = (meter: number): boolean =>
      hudModel(
        matchWith((state) => {
          state.fighters[0].special = meter;
        }),
      ).fighters[0].specialReady;
    expect(ready(SPECIAL_MAX - 1)).toBe(false);
    expect(ready(SPECIAL_MAX)).toBe(true);
  });

  it('is super ready exactly at the full meter', () => {
    const ready = (meter: number): boolean =>
      hudModel(
        matchWith((state) => {
          state.fighters[0].super = meter;
        }),
      ).fighters[0].superReady;
    expect(ready(SUPER_MAX - 1)).toBe(false);
    expect(ready(SUPER_MAX)).toBe(true);
  });
});

describe('hudModel timer, combo and pips', () => {
  it('never shows a negative timer', () => {
    const model = hudModel(
      matchWith((state) => {
        state.roundTicksLeft = -30;
      }),
    );
    expect(model.timerSeconds).toBe(0);
  });

  it('shows a full round as 60 seconds', () => {
    const model = hudModel(
      matchWith((state) => {
        state.roundTicksLeft = ROUND_TICKS;
      }),
    );
    expect(model.timerSeconds).toBe(60);
  });

  it('carries combo counts and round wins per fighter', () => {
    const model = hudModel(
      matchWith((state) => {
        state.fighters[1].comboHits = 3;
        state.roundWins = [1, 0];
      }),
    );
    expect(model.fighters.map((fighter) => fighter.comboHits)).toEqual([0, 3]);
    expect(model.fighters.map((fighter) => fighter.roundWins)).toEqual([1, 0]);
  });
});

describe('hudModel passive text', () => {
  it('is empty for On a Roll with no stacks and counts the stacks otherwise', () => {
    const none = hudModel(matchWith(() => undefined));
    const stacked = hudModel(
      matchWith((state) => {
        state.fighters[0].passive.rollStacks = ROLL_MAX_STACKS;
      }),
    );
    expect(none.fighters[0].passiveText).toBe('');
    expect(stacked.fighters[0].passiveText).toBe(`Roll x${ROLL_MAX_STACKS}`);
  });

  it('shows the shield share while up and a reboot countdown while down', () => {
    const withShield = (shieldHp: number, shieldCooldown = 0): string =>
      hudModel(
        matchWith((state) => {
          state.fighters[1].passive.shieldHp = shieldHp;
          state.fighters[1].passive.shieldCooldown = shieldCooldown;
        }),
      ).fighters[1].passiveText;
    expect(withShield(SHIELD_HP)).toBe('Shield 100%');
    expect(withShield(SHIELD_HP / 2)).toBe('Shield 50%');
    expect(withShield(0, 120)).toBe('Shield back in 2s');
  });
});
