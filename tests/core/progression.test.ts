import { describe, expect, it } from 'vitest';
import {
  awardMatch,
  defaultSave,
  LEADERBOARD_MAX,
  type LeaderboardEntry,
  type MatchResult,
  NotEnoughApprovalError,
  parseSave,
  purchaseUnlock,
  unlockCost,
} from '../../src/core/progression';

const STARTERS = ['bhashan', 'dashboard', 'filebabu', 'canteen'];

function result(overrides: Partial<MatchResult> = {}): MatchResult {
  return {
    mode: 'ai',
    playerFighterId: 'bhashan',
    opponentFighterId: 'dumdaar',
    difficulty: 'panchayat',
    playerWon: true,
    isDraw: false,
    healthPct: 50,
    roundsWon: 2,
    ...overrides,
  };
}

describe('defaultSave', () => {
  it('has starters unlocked and 80 volumes', () => {
    const save = defaultSave();
    expect(save.version).toBe(1);
    expect(save.approval).toBe(0);
    expect(save.unlocked).toEqual(STARTERS);
    expect(save.options).toEqual({ masterVolume: 80, musicVolume: 80, sfxVolume: 80 });
  });
});

describe('parseSave', () => {
  it.each([
    ['null', null],
    ['empty string', ''],
    ['garbage', '{nope'],
    ['non-object json', '42'],
    ['array json', '[]'],
    ['wrong version', JSON.stringify({ ...defaultSave(), version: 2, approval: 999 })],
  ])('returns defaults for %s', (_label, raw) => {
    expect(parseSave(raw)).toEqual(defaultSave());
  });

  it.each([
    ['negative', -5],
    ['a string', 'abc'],
    ['null', null],
  ])('turns %s approval into 0', (_label, approval) => {
    const raw = JSON.stringify({ ...defaultSave(), approval });
    expect(parseSave(raw).approval).toBe(0);
  });

  it('keeps valid approval', () => {
    expect(parseSave(JSON.stringify({ ...defaultSave(), approval: 120 })).approval).toBe(120);
  });

  it('drops unknown fighter ids and keeps starters', () => {
    const raw = JSON.stringify({
      ...defaultSave(),
      unlocked: ['dumdaar', 'ghost'],
      beaten: ['ghost', 'chhote'],
    });
    const save = parseSave(raw);
    expect(save.unlocked).toEqual([...STARTERS, 'dumdaar']);
    expect(save.beaten).toEqual(['chhote']);
  });

  it('clamps volumes to integers 0..100', () => {
    const raw = JSON.stringify({
      ...defaultSave(),
      options: { masterVolume: 150, musicVolume: -3, sfxVolume: 42.7 },
    });
    expect(parseSave(raw).options).toEqual({ masterVolume: 100, musicVolume: 0, sfxVolume: 42 });
  });

  it('defaults non-numeric volumes', () => {
    const raw = JSON.stringify({ ...defaultSave(), options: { masterVolume: 'x' } });
    expect(parseSave(raw).options).toEqual(defaultSave().options);
  });

  it('sanitises and truncates the leaderboard', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({
      fighterId: 'bhashan',
      difficulty: 'cm',
      approval: 200,
      score: i,
    }));
    const raw = JSON.stringify({
      ...defaultSave(),
      leaderboard: [
        ...entries,
        { fighterId: 'ghost', difficulty: 'cm', approval: 1, score: 99 },
        7,
      ],
    });
    const board = parseSave(raw).leaderboard;
    expect(board).toHaveLength(LEADERBOARD_MAX);
    expect(board[0]?.score).toBe(14);
  });

  it('round-trips a default save', () => {
    expect(parseSave(JSON.stringify(defaultSave()))).toEqual(defaultSave());
  });
});

describe('awardMatch', () => {
  it.each([
    ['panchayat', 50],
    ['mla', 100],
    ['cm', 200],
    ['pm', 400],
  ] as const)('win on %s awards %i', (difficulty, points) => {
    expect(awardMatch(defaultSave(), result({ difficulty })).approval).toBe(points);
  });

  it('loss and draw award 10', () => {
    expect(awardMatch(defaultSave(), result({ playerWon: false })).approval).toBe(10);
    expect(awardMatch(defaultSave(), result({ playerWon: false, isDraw: true })).approval).toBe(10);
  });

  it('hotseat awards nothing and adds no entry', () => {
    const save = awardMatch(defaultSave(), result({ mode: 'hotseat', difficulty: null }));
    expect(save).toEqual(defaultSave());
  });

  it('does not mutate its input', () => {
    const before = defaultSave();
    awardMatch(before, result());
    expect(before).toEqual(defaultSave());
  });

  it('adds a leaderboard entry only for an AI win', () => {
    const win = awardMatch(
      defaultSave(),
      result({ difficulty: 'mla', healthPct: 40, roundsWon: 2 }),
    );
    expect(win.leaderboard).toEqual([
      { fighterId: 'bhashan', difficulty: 'mla', approval: 100, score: 190 },
    ]);
    expect(awardMatch(defaultSave(), result({ playerWon: false })).leaderboard).toEqual([]);
  });

  it.each([
    ['panchayat', false],
    ['mla', false],
    ['cm', true],
    ['pm', true],
  ] as const)('beating locked fighter on %s unlocks=%s', (difficulty, unlocks) => {
    const save = awardMatch(defaultSave(), result({ difficulty }));
    expect(save.beaten).toContain('dumdaar');
    expect(save.unlocked.includes('dumdaar')).toBe(unlocks);
  });

  it('losing to a locked fighter does not unlock or mark beaten', () => {
    const save = awardMatch(defaultSave(), result({ difficulty: 'pm', playerWon: false }));
    expect(save.beaten).toEqual([]);
    expect(save.unlocked).toEqual(STARTERS);
  });

  it('repeat unlock does not duplicate', () => {
    const once = awardMatch(defaultSave(), result({ difficulty: 'cm' }));
    const twice = awardMatch(once, result({ difficulty: 'cm' }));
    expect(twice.unlocked.filter((id) => id === 'dumdaar')).toHaveLength(1);
    expect(twice.beaten.filter((id) => id === 'dumdaar')).toHaveLength(1);
  });

  it('keeps the leaderboard at 10, sorted by score descending', () => {
    let save = defaultSave();
    for (let i = 0; i < 12; i += 1) {
      save = awardMatch(save, result({ healthPct: i * 3, roundsWon: 1 }));
    }
    const scores = save.leaderboard.map((entry: LeaderboardEntry) => entry.score);
    expect(scores).toHaveLength(LEADERBOARD_MAX);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBe(50 + 33 + 25);
  });
});

describe('unlocks by purchase', () => {
  it.each([
    ['dumdaar', 300],
    ['chhote', 300],
    ['ilaka', 500],
    ['retake', 500],
  ])('cost of %s is %i', (id, cost) => {
    expect(unlockCost(id)).toBe(cost);
  });

  it('buying deducts approval and unlocks', () => {
    const save = purchaseUnlock({ ...defaultSave(), approval: 350 }, 'dumdaar');
    expect(save.approval).toBe(50);
    expect(save.unlocked).toContain('dumdaar');
  });

  it('shortfall throws NotEnoughApprovalError', () => {
    expect(() => purchaseUnlock({ ...defaultSave(), approval: 299 }, 'dumdaar')).toThrow(
      NotEnoughApprovalError,
    );
  });

  it('repeat purchase is a no-op and costs nothing', () => {
    const once = purchaseUnlock({ ...defaultSave(), approval: 600 }, 'dumdaar');
    expect(purchaseUnlock(once, 'dumdaar')).toEqual(once);
  });

  it('starters are already unlocked, so buying is a no-op', () => {
    const save = { ...defaultSave(), approval: 10 };
    expect(purchaseUnlock(save, 'bhashan')).toEqual(save);
  });
});

describe('awardMatch score sanitising', () => {
  const WIN = {
    mode: 'ai' as const,
    playerFighterId: 'bhashan',
    opponentFighterId: 'dashboard',
    difficulty: 'mla' as const,
    playerWon: true,
    isDraw: false,
    roundsWon: 2,
  };
  const BASE_SCORE = 100 + 25 * 2;

  it.each([
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    [Number.NEGATIVE_INFINITY, 0],
    [-40, 0],
    [50.9, 50],
    [100, 100],
    [500, 100],
  ])('scores a health percent of %f as %i', (healthPct, counted) => {
    const save = awardMatch(defaultSave(), { ...WIN, healthPct });
    expect(save.leaderboard[0]?.score).toBe(BASE_SCORE + counted);
  });
});
