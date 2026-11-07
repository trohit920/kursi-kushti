import { describe, expect, it } from 'vitest';
import {
  type CustomFighterSpec,
  defaultChoices,
  visualFromChoices,
} from '../../src/core/customFighter';
import {
  awardMatch,
  defaultSave,
  LEADERBOARD_MAX,
  type LeaderboardEntry,
  MAX_STORED_COUNT,
  type MatchResult,
  NotEnoughApprovalError,
  parseSave,
  purchaseUnlock,
  SAVE_VERSION,
  unlockCost,
} from '../../src/core/progression';

const STARTERS = ['mody', 'rahool', 'kejri', 'akhil', 'cockroach', 'maya'];
const OLD_ROSTER_IDS = [
  'bhashan',
  'dashboard',
  'dumdaar',
  'chhote',
  'ilaka',
  'filebabu',
  'canteen',
  'retake',
];

function result(overrides: Partial<MatchResult> = {}): MatchResult {
  return {
    mode: 'ai',
    playerFighterId: 'mody',
    opponentFighterId: 'gavel',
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
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.approval).toBe(0);
    expect(save.unlocked).toEqual(STARTERS);
    expect(save.options).toEqual({ masterVolume: 80, musicVolume: 80, sfxVolume: 80 });
  });
});

describe('parseSave with hostile numbers', () => {
  it('clamps an enormous approval and score so they print as plain digits', () => {
    const entry = { fighterId: 'mody', difficulty: 'mla', approval: 1e308, score: 1e308 };
    const raw = JSON.stringify({ ...defaultSave(), approval: 1e308, leaderboard: [entry] });
    const save = parseSave(raw);
    expect(save.approval).toBe(MAX_STORED_COUNT);
    expect(String(save.approval)).not.toContain('e');
    expect(save.leaderboard[0]?.score).toBe(MAX_STORED_COUNT);
  });
});

describe('parseSave', () => {
  it.each([
    ['null', null],
    ['empty string', ''],
    ['garbage', '{nope'],
    ['non-object json', '42'],
    ['array json', '[]'],
    ['wrong version', JSON.stringify({ ...defaultSave(), version: 4, approval: 999 })],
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
      unlocked: ['gavel', 'ghost'],
      beaten: ['ghost', 'cockroach'],
    });
    const save = parseSave(raw);
    expect(save.unlocked).toEqual([...STARTERS, 'gavel']);
    expect(save.beaten).toEqual(['cockroach']);
  });

  it('upgrades a version 1 save instead of resetting it, dropping the retired roster', () => {
    const raw = JSON.stringify({
      version: 1,
      approval: 640,
      unlocked: [...OLD_ROSTER_IDS, 'gavel'],
      beaten: [...OLD_ROSTER_IDS, 'shaw'],
      leaderboard: [
        { fighterId: 'bhashan', difficulty: 'cm', approval: 200, score: 300 },
        { fighterId: 'mody', difficulty: 'cm', approval: 200, score: 250 },
      ],
      options: { masterVolume: 30, musicVolume: 40, sfxVolume: 50 },
    });
    const save = parseSave(raw);
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.approval).toBe(640);
    expect(save.unlocked).toEqual([...STARTERS, 'gavel']);
    expect(save.beaten).toEqual(['shaw']);
    expect(save.leaderboard).toEqual([
      { fighterId: 'mody', difficulty: 'cm', approval: 200, score: 250 },
    ]);
    expect(save.options).toEqual({ masterVolume: 30, musicVolume: 40, sfxVolume: 50 });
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
      fighterId: 'mody',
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
      { fighterId: 'mody', difficulty: 'mla', approval: 100, score: 190 },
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
    expect(save.beaten).toContain('gavel');
    expect(save.unlocked.includes('gavel')).toBe(unlocks);
  });

  it('losing to a locked fighter does not unlock or mark beaten', () => {
    const save = awardMatch(defaultSave(), result({ difficulty: 'pm', playerWon: false }));
    expect(save.beaten).toEqual([]);
    expect(save.unlocked).toEqual(STARTERS);
  });

  it('repeat unlock does not duplicate', () => {
    const once = awardMatch(defaultSave(), result({ difficulty: 'cm' }));
    const twice = awardMatch(once, result({ difficulty: 'cm' }));
    expect(twice.unlocked.filter((id) => id === 'gavel')).toHaveLength(1);
    expect(twice.beaten.filter((id) => id === 'gavel')).toHaveLength(1);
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
    ['shaw', 300],
    ['gavel', 300],
    ['tez', 300],
    ['palti', 300],
    ['cyber', 500],
    ['ribbon', 500],
    ['camera', 500],
    ['anna', 500],
  ])('cost of %s is %i', (id, cost) => {
    expect(unlockCost(id)).toBe(cost);
  });

  it('buying deducts approval and unlocks', () => {
    const save = purchaseUnlock({ ...defaultSave(), approval: 350 }, 'gavel');
    expect(save.approval).toBe(50);
    expect(save.unlocked).toContain('gavel');
  });

  it('shortfall throws NotEnoughApprovalError', () => {
    expect(() => purchaseUnlock({ ...defaultSave(), approval: 299 }, 'gavel')).toThrow(
      NotEnoughApprovalError,
    );
  });

  it('repeat purchase is a no-op and costs nothing', () => {
    const once = purchaseUnlock({ ...defaultSave(), approval: 600 }, 'gavel');
    expect(purchaseUnlock(once, 'gavel')).toEqual(once);
  });

  it('starters are already unlocked, so buying is a no-op', () => {
    const save = { ...defaultSave(), approval: 10 };
    expect(purchaseUnlock(save, 'mody')).toEqual(save);
  });
});

describe('awardMatch score sanitising', () => {
  const WIN = {
    mode: 'ai' as const,
    playerFighterId: 'mody',
    opponentFighterId: 'cyber',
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

describe('save version 3 and custom fighters', () => {
  const spec = (id: string, name: string): CustomFighterSpec => ({
    id,
    name,
    style: 'kejri',
    visual: visualFromChoices(defaultChoices()),
  });

  it('is version 3, and a version 2 save upgrades with its progress and no custom fighters', () => {
    expect(SAVE_VERSION).toBe(3);
    const raw = JSON.stringify({
      version: 2,
      approval: 410,
      unlocked: [...STARTERS, 'gavel'],
      beaten: ['shaw'],
      leaderboard: [{ fighterId: 'mody', difficulty: 'cm', approval: 200, score: 250 }],
      options: { masterVolume: 30, musicVolume: 40, sfxVolume: 50 },
    });
    const save = parseSave(raw);
    expect(save.version).toBe(3);
    expect(save.approval).toBe(410);
    expect(save.unlocked).toEqual([...STARTERS, 'gavel']);
    expect(save.beaten).toEqual(['shaw']);
    expect(save.leaderboard).toHaveLength(1);
    expect(save.customFighters).toEqual([]);
  });

  it('round-trips custom fighters through JSON', () => {
    const saved = {
      ...defaultSave(),
      customFighters: [spec('custom-aaaa', 'Zed'), spec('custom-bbbb', 'Yan')],
    };
    expect(parseSave(JSON.stringify(saved))).toEqual(saved);
  });

  it('drops bad custom fighters on load and keeps the good ones', () => {
    const good = spec('custom-aaaa', 'Zed');
    const raw = JSON.stringify({
      ...defaultSave(),
      customFighters: [
        good,
        { ...good, id: 'custom-bbbb', style: 'ghost' },
        7,
        null,
        { ...good, id: 'mody' },
      ],
    });
    expect(parseSave(raw).customFighters).toEqual([good]);
  });

  it('keeps a leaderboard entry for a custom fighter that no longer exists', () => {
    const raw = JSON.stringify({
      ...defaultSave(),
      leaderboard: [{ fighterId: 'custom-zzzz', difficulty: 'cm', approval: 200, score: 300 }],
    });
    expect(parseSave(raw).leaderboard).toEqual([
      { fighterId: 'custom-zzzz', difficulty: 'cm', approval: 200, score: 300 },
    ]);
  });

  it('still drops a leaderboard entry with a malformed fighter id', () => {
    const raw = JSON.stringify({
      ...defaultSave(),
      leaderboard: [{ fighterId: 'custom-<b>', difficulty: 'cm', approval: 200, score: 300 }],
    });
    expect(parseSave(raw).leaderboard).toEqual([]);
  });

  it('awards a custom fighter normal approval and a leaderboard place', () => {
    const won = awardMatch(
      { ...defaultSave(), customFighters: [spec('custom-aaaa', 'Zed')] },
      result({ playerFighterId: 'custom-aaaa', opponentFighterId: 'cyber', difficulty: 'cm' }),
    );
    expect(won.approval).toBe(200);
    expect(won.leaderboard[0]?.fighterId).toBe('custom-aaaa');
  });

  it('never records a custom opponent as beaten or unlocked', () => {
    const won = awardMatch(
      defaultSave(),
      result({ playerFighterId: 'mody', opponentFighterId: 'custom-aaaa', difficulty: 'pm' }),
    );
    expect(won.beaten).toEqual([]);
    expect(won.unlocked).toEqual(defaultSave().unlocked);
  });
});
