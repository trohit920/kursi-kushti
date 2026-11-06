import { describe, expect, it } from 'vitest';
import type { DifficultyId } from '../../src/core/ai/difficulty';
import {
  awardMatch,
  awardRun,
  type BeatenOpponent,
  defaultSave,
  LOSS_APPROVAL,
  type MatchResult,
  type RunResult,
  runApproval,
  WIN_APPROVAL,
} from '../../src/core/progression';

/** The first few lockable fighters, as rivals beaten on one tier. */
function beaten(count: number, difficulty: DifficultyId = 'mla'): BeatenOpponent[] {
  return ['shaw', 'gavel', 'tez', 'palti', 'cyber']
    .slice(0, count)
    .map((fighterId) => ({ fighterId, difficulty }));
}

const RALLY: RunResult = {
  kind: 'rally',
  playerFighterId: 'mody',
  difficulty: 'mla',
  won: false,
  beaten: [],
  healthPct: 40,
};

describe('runApproval', () => {
  it('pays half a win per rival in a rumble, plus the win bonus', () => {
    expect(runApproval({ ...RALLY, won: true, beaten: beaten(5) })).toBe(
      5 * (WIN_APPROVAL.mla / 2) + WIN_APPROVAL.mla,
    );
    expect(runApproval({ ...RALLY, beaten: beaten(3) })).toBe(
      3 * (WIN_APPROVAL.mla / 2) + LOSS_APPROVAL,
    );
    expect(runApproval(RALLY)).toBe(LOSS_APPROVAL);
  });

  it('pays each tournament win on its own tier, plus the champion bonus', () => {
    const wins: BeatenOpponent[] = [
      { fighterId: 'shaw', difficulty: 'mla' },
      { fighterId: 'gavel', difficulty: 'cm' },
      { fighterId: 'tez', difficulty: 'pm' },
    ];
    const result: RunResult = { ...RALLY, kind: 'tournament', won: true, beaten: wins };
    expect(runApproval(result)).toBe(
      WIN_APPROVAL.mla + WIN_APPROVAL.cm + WIN_APPROVAL.pm + 2 * WIN_APPROVAL.mla,
    );
    expect(runApproval({ ...result, won: false, beaten: wins.slice(0, 1) })).toBe(
      WIN_APPROVAL.mla + LOSS_APPROVAL,
    );
  });
});

describe('awardRun', () => {
  it('adds the approval once and leaves the input save alone', () => {
    const save = defaultSave();
    const result = { ...RALLY, won: true, beaten: beaten(5) };
    const after = awardRun(save, result);
    expect(save.approval).toBe(0);
    expect(after.approval).toBe(runApproval(result));
  });

  it('marks rivals beaten and unlocks only those beaten on CM or PM', () => {
    const low = awardRun(defaultSave(), { ...RALLY, beaten: beaten(1, 'mla') });
    expect(low.beaten).toEqual(['shaw']);
    expect(low.unlocked).not.toContain('shaw');
    const high = awardRun(defaultSave(), { ...RALLY, difficulty: 'cm', beaten: beaten(2, 'cm') });
    expect(high.unlocked).toContain('shaw');
    expect(high.unlocked).toContain('gavel');
  });

  it('puts a won run on the leaderboard once and a lost run not at all', () => {
    const won = awardRun(defaultSave(), { ...RALLY, won: true, beaten: beaten(5) });
    expect(won.leaderboard).toHaveLength(1);
    expect(won.leaderboard[0]).toMatchObject({ fighterId: 'mody', difficulty: 'mla' });
    expect(awardRun(defaultSave(), { ...RALLY, beaten: beaten(4) }).leaderboard).toEqual([]);
  });
});

describe('match type rewards', () => {
  const win: MatchResult = {
    mode: 'ai',
    playerFighterId: 'mody',
    opponentFighterId: 'kejri',
    difficulty: 'panchayat',
    playerWon: true,
    isDraw: false,
    healthPct: 50,
    roundsWon: 1,
  };

  it('pays the classic amount with no rules named or on classic rules', () => {
    const plain = WIN_APPROVAL.panchayat;
    expect(awardMatch(defaultSave(), win).approval).toBe(plain);
    expect(awardMatch(defaultSave(), { ...win, rules: 'classic' }).approval).toBe(plain);
  });

  it.each([
    ['lastman', 75],
    ['nomans', 60],
    ['tlc', 60],
  ] as const)('pays a %s win on Panchayat %i', (rules, amount) => {
    expect(awardMatch(defaultSave(), { ...win, rules }).approval).toBe(amount);
  });

  it('pays the same consolation for a loss or draw in any mode', () => {
    const loss = { ...win, playerWon: false, rules: 'lastman' as const };
    expect(awardMatch(defaultSave(), loss).approval).toBe(LOSS_APPROVAL);
    const draw = { ...win, playerWon: false, isDraw: true, rules: 'nomans' as const };
    expect(awardMatch(defaultSave(), draw).approval).toBe(LOSS_APPROVAL);
  });

  it('pays nothing in hotseat', () => {
    const hotseat = { ...win, mode: 'hotseat' as const, difficulty: null, rules: 'tlc' as const };
    expect(awardMatch(defaultSave(), hotseat).approval).toBe(0);
  });
});
