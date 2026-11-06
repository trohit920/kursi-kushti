import { describe, expect, it } from 'vitest';
import { FIGHTERS } from '../../src/core/data/fighters';
import { createTournament, recordPlayerMatch } from '../../src/core/tournament';
import { bracketModel } from '../../src/ui/bracketModel';

const CONFIG = {
  seed: 42,
  playerId: 'mody',
  roster: Object.keys(FIGHTERS),
  difficulty: 'mla' as const,
};

/** Names each fighter by upper-casing its id. */
const nameOf = (id: string): string => id.toUpperCase();

describe('bracketModel', () => {
  it('lays out three rounds of four, two and one matches', () => {
    const model = bracketModel(createTournament(CONFIG), nameOf);
    expect(model.rounds.map((round) => round.title)).toEqual([
      'Quarter-finals',
      'Semi-finals',
      'Final',
    ]);
    expect(model.rounds.map((round) => round.matches.length)).toEqual([4, 2, 1]);
  });

  it('marks the player, the current match and the empty seats', () => {
    const model = bracketModel(createTournament(CONFIG), nameOf);
    const opening = model.rounds[0]?.matches ?? [];
    const current = opening.filter((match) => match.isCurrent);
    expect(current).toHaveLength(1);
    expect(current[0]?.sides.some((side) => side.isPlayer && side.name === 'MODY')).toBe(true);
    expect(model.rounds[2]?.matches[0]?.sides[0]?.name).toBeNull();
    expect(model.nextLabel).toBe('Quarter-final on MLA');
  });

  it('marks winners and losers once a match is decided', () => {
    const model = bracketModel(recordPlayerMatch(createTournament(CONFIG), true), nameOf);
    const decided = model.rounds[0]?.matches ?? [];
    for (const match of decided) {
      expect(match.isCurrent).toBe(false);
      expect(match.sides.filter((side) => side.outcome === 'won')).toHaveLength(1);
      expect(match.sides.filter((side) => side.outcome === 'lost')).toHaveLength(1);
    }
    expect(model.nextLabel).toBe('Semi-final on CM');
  });

  it('has no next match once the run is over', () => {
    const over = recordPlayerMatch(createTournament(CONFIG), false);
    expect(bracketModel(over, nameOf).nextLabel).toBeNull();
  });
});
