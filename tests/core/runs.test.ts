import { describe, expect, it } from 'vitest';
import { FIGHTERS } from '../../src/core/data/fighters';
import { createMatch } from '../../src/core/match';
import { nextFight, recordFight, runResult, startRun } from '../../src/core/runs';
import type { MatchState } from '../../src/core/types';

const ROSTER = Object.keys(FIGHTERS);
const BASE = { seed: 7, playerId: 'mody', roster: ROSTER, difficulty: 'mla' as const };

/** A finished match with the given winner and the player left on the given health. */
function ended(winner: 0 | 1 | null, health = 1000): Pick<MatchState, 'winner' | 'fighters'> {
  const match = createMatch({ fighterIds: ['mody', 'cyber'], seed: 1 });
  match.fighters[0].health = health;
  return { winner, fighters: match.fighters };
}

describe('a rally run', () => {
  it('asks for five one-round fights, carrying the player from the second on', () => {
    let run = startRun('rally', BASE);
    const first = nextFight(run);
    expect(first).toMatchObject({ number: 1, total: 5, maxRounds: 1, difficulty: 'mla' });
    expect(first?.playerStart).toBeNull();
    run = recordFight(run, ended(0));
    const second = nextFight(run);
    expect(second?.number).toBe(2);
    expect(second?.playerStart?.health).toBeGreaterThan(1000);
    expect(second?.difficulty).toBe('mla');
  });

  it('keeps every rumble fight at the picked tier', () => {
    let run = startRun('rally', { ...BASE, difficulty: 'panchayat' });
    const tiers: Array<string | undefined> = [];
    for (let fight = 0; fight < 5; fight++) {
      tiers.push(nextFight(run)?.difficulty);
      run = recordFight(run, ended(0));
    }
    expect(tiers).toEqual(Array(5).fill('panchayat'));
  });

  it('has no result until it ends, then one naming the beaten rivals at the picked tier', () => {
    let run = startRun('rally', BASE);
    expect(runResult(run, 50)).toBeNull();
    run = recordFight(run, ended(0));
    const beaten = nextFight(startRun('rally', BASE))?.opponentId;
    run = recordFight(run, ended(1, 0));
    expect(nextFight(run)).toBeNull();
    expect(runResult(run, 50)).toEqual({
      kind: 'rally',
      playerFighterId: 'mody',
      difficulty: 'mla',
      won: false,
      beaten: [{ fighterId: beaten, difficulty: 'mla' }],
      healthPct: 50,
    });
  });
});

describe('a tournament run', () => {
  it('asks for best-of-three fights with the tier climbing by round', () => {
    let run = startRun('tournament', BASE);
    const first = nextFight(run);
    expect(first).toMatchObject({ number: 1, total: 3, maxRounds: null, difficulty: 'mla' });
    expect(first?.playerStart).toBeNull();
    run = recordFight(run, ended(0));
    expect(nextFight(run)).toMatchObject({ number: 2, difficulty: 'cm' });
  });

  it('replays a drawn match by leaving the bracket as it was', () => {
    const run = startRun('tournament', BASE);
    expect(recordFight(run, ended(null))).toEqual(run);
  });

  it('wins after three matches with the tiers it beat them on', () => {
    let run = startRun('tournament', BASE);
    for (let i = 0; i < 3; i++) run = recordFight(run, ended(0));
    expect(nextFight(run)).toBeNull();
    const result = runResult(run, 80);
    expect(result?.won).toBe(true);
    expect(result?.beaten.map((entry) => entry.difficulty)).toEqual(['mla', 'cm', 'pm']);
  });
});
