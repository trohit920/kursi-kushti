import { describe, expect, it } from 'vitest';
import { createMatch } from '../../src/core/match';
import {
  awardRun,
  defaultSave,
  type MatchResult,
  type RunResult,
} from '../../src/core/progression';
import type { MatchState } from '../../src/core/types';
import { matchResultText, resultsModel, runResultsModel } from '../../src/ui/resultsModel';

const NAMES: [string, string] = ['Red', 'Blue'];

/** Builds a match with phase and field overrides. */
function matchWith(overrides: Partial<MatchState>): MatchState {
  return { ...createMatch({ fighterIds: ['mody', 'cyber'], seed: 1 }), ...overrides };
}

/** A finished match result against the AI. */
function resultWith(overrides: Partial<MatchResult>): MatchResult {
  return {
    mode: 'ai',
    playerFighterId: 'mody',
    opponentFighterId: 'gavel',
    difficulty: 'cm',
    playerWon: true,
    isDraw: false,
    healthPct: 50,
    roundsWon: 2,
    ...overrides,
  };
}

describe('matchResultText', () => {
  it('names the winner or calls a draw', () => {
    expect(matchResultText(matchWith({ winner: 0 }), NAMES)).toBe('Red wins!');
    expect(matchResultText(matchWith({ winner: 1 }), NAMES)).toBe('Blue wins!');
    expect(matchResultText(matchWith({ winner: null, isDraw: true }), NAMES)).toBe("It's a draw!");
  });
});

describe('resultsModel', () => {
  const before = { ...defaultSave(), approval: 100 };
  const state = matchWith({ winner: 0, roundWins: [2, 0] });

  it('reports approval gained, the new total and the score line', () => {
    const after = { ...before, approval: 300 };
    const model = resultsModel({ before, after, result: resultWith({}), state, names: NAMES });
    expect(model.approvalGained).toBe(200);
    expect(model.approvalTotal).toBe(300);
    expect(model.showApproval).toBe(true);
    expect(model.rounds).toEqual([2, 0]);
  });

  it('names only the fighters this match unlocked', () => {
    const after = { ...before, unlocked: [...before.unlocked, 'gavel'] };
    const model = resultsModel({ before, after, result: resultWith({}), state, names: NAMES });
    expect(model.newUnlocks).toEqual(['Gavel Saheb']);
    const same = resultsModel({
      before: after,
      after,
      result: resultWith({}),
      state,
      names: NAMES,
    });
    expect(same.newUnlocks).toEqual([]);
  });

  it('hides approval in a hotseat match', () => {
    const result = resultWith({ mode: 'hotseat', difficulty: null });
    const model = resultsModel({ before, after: before, result, state, names: NAMES });
    expect(model.showApproval).toBe(false);
  });

  it.each<[string, Partial<MatchState>, Partial<MatchResult>, string]>([
    ['a clean sweep', { winner: 0, roundWins: [2, 0] }, {}, 'Landslide.'],
    ['a close win', { winner: 0, roundWins: [2, 1] }, {}, 'Recount pending.'],
    [
      'a loss to the AI',
      { winner: 1, roundWins: [0, 2] },
      { playerWon: false },
      'Deposit forfeited.',
    ],
    [
      'a draw',
      { winner: null, isDraw: true, roundWins: [1, 1] },
      { playerWon: false, isDraw: true },
      'Hung assembly.',
    ],
    [
      'player 2 sweeping a hotseat match',
      { winner: 1, roundWins: [0, 2] },
      { mode: 'hotseat', difficulty: null, playerWon: false },
      'Landslide.',
    ],
  ])('gives %s its line', (_label, stateFields, resultFields, quip) => {
    const model = resultsModel({
      before,
      after: before,
      result: resultWith(resultFields),
      state: matchWith(stateFields),
      names: NAMES,
    });
    expect(model.quip).toBe(quip);
  });
});

describe('runResultsModel', () => {
  const rally: RunResult = {
    kind: 'rally',
    playerFighterId: 'mody',
    difficulty: 'cm',
    won: true,
    beaten: [{ fighterId: 'gavel', difficulty: 'cm' }],
    healthPct: 50,
  };

  it('headlines each way a run can end, with the score it reached', () => {
    const before = defaultSave();
    const model = (result: RunResult) => runResultsModel(before, awardRun(before, result), result);
    expect(model(rally).headline).toBe('Rally cleared!');
    expect(model({ ...rally, won: false }).headline).toBe('Rally over');
    expect(model({ ...rally, kind: 'tournament' }).headline).toBe('Champion!');
    expect(model({ ...rally, kind: 'tournament', won: false }).headline).toBe('Knocked out');
    expect(model(rally).scoreLine).toBe('1 of 5 rivals beaten.');
    expect(model({ ...rally, kind: 'tournament' }).scoreLine).toBe('1 of 3 matches won.');
  });

  it('reports the approval of the one award and the fighters it unlocked', () => {
    const before = defaultSave();
    const after = awardRun(before, rally);
    const model = runResultsModel(before, after, rally);
    expect(model.showApproval).toBe(true);
    expect(model.approvalGained).toBe(after.approval);
    expect(model.newUnlocks).toEqual(['Gavel Saheb']);
  });
});

describe('the No Man Standing draw', () => {
  it('takes its own title, in place of a plain draw', () => {
    const state = matchWith({ phase: 'matchEnd', isDraw: true, winner: null });
    const save = defaultSave();
    const result = resultWith({ playerWon: false, isDraw: true, roundsWon: 0 });
    const input = { before: save, after: save, result, state, names: NAMES };
    expect(resultsModel(input).headline).toBe("It's a draw!");
    expect(resultsModel({ ...input, noManStanding: true }).headline).toBe('No man standing');
  });
});
