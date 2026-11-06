import { describe, expect, it } from 'vitest';
import type { MatchSetup } from '../../src/app/game';
import { buildMatchResult } from '../../src/app/matchResult';
import { getFighterDef } from '../../src/core/data/fighters';
import { createMatch } from '../../src/core/match';
import type { MatchState } from '../../src/core/types';

const AI_SETUP: MatchSetup = {
  mode: 'ai',
  fighterIds: ['mody', 'gavel'],
  defs: [getFighterDef('mody'), getFighterDef('gavel')],
  difficulty: 'cm',
  seed: 9,
  arena: 'rallyGround',
};

/** A finished match where player 1 ends on the given health. */
function endedMatch(health: number, overrides: Partial<MatchState> = {}): MatchState {
  const match = createMatch({ fighterIds: AI_SETUP.fighterIds, seed: AI_SETUP.seed });
  match.fighters[0].health = health;
  return { ...match, phase: 'matchEnd', winner: 0, roundWins: [2, 1], ...overrides };
}

describe('buildMatchResult', () => {
  it('copies the fighters, mode and difficulty from the setup', () => {
    const result = buildMatchResult(endedMatch(1500), AI_SETUP);
    expect(result.mode).toBe('ai');
    expect(result.playerFighterId).toBe('mody');
    expect(result.opponentFighterId).toBe('gavel');
    expect(result.difficulty).toBe('cm');
  });

  it('carries the rules of the match into the result', () => {
    expect(buildMatchResult(endedMatch(1500), AI_SETUP).rules).toBe('classic');
    expect(buildMatchResult(endedMatch(1500), { ...AI_SETUP, rules: 'tlc' }).rules).toBe('tlc');
  });

  it('takes rounds won from the player side', () => {
    expect(buildMatchResult(endedMatch(1500), AI_SETUP).roundsWon).toBe(2);
  });

  it.each([
    [3000, 100],
    [1500, 50],
    [1, 0],
    [0, 0],
    [-40, 0],
  ])('turns %i final health into %i percent', (health, pct) => {
    expect(buildMatchResult(endedMatch(health), AI_SETUP).healthPct).toBe(pct);
  });

  it('reports win, loss and draw', () => {
    expect(buildMatchResult(endedMatch(10), AI_SETUP).playerWon).toBe(true);
    const lost = buildMatchResult(endedMatch(0, { winner: 1 }), AI_SETUP);
    expect(lost.playerWon).toBe(false);
    expect(lost.isDraw).toBe(false);
    const draw = buildMatchResult(endedMatch(0, { winner: null, isDraw: true }), AI_SETUP);
    expect(draw.playerWon).toBe(false);
    expect(draw.isDraw).toBe(true);
  });
});
