import { describe, expect, it } from 'vitest';
import { FIGHTERS } from '../../src/core/data/fighters';
import {
  BRACKET_MATCHES,
  BRACKET_SIZE,
  createTournament,
  playerMatchIndex,
  playerMatchTier,
  recordPlayerMatch,
  roundOfMatch,
  type TournamentConfig,
  TournamentRosterError,
  type TournamentState,
} from '../../src/core/tournament';
import { deepFreeze } from './helpers';

const ROSTER = Object.keys(FIGHTERS);
const CONFIG: TournamentConfig = {
  seed: 42,
  playerId: 'mody',
  roster: ROSTER,
  difficulty: 'mla',
};
const FAIRNESS_SEEDS = 1400;

/** Plays the player's matches with a fixed answer until the run ends. */
function playOut(start: TournamentState, won: boolean): TournamentState {
  let state = start;
  for (let i = 0; i < BRACKET_MATCHES && state.status === 'playing'; i++) {
    state = recordPlayerMatch(state, won);
  }
  return state;
}

/** Everyone in the opening round, in slot order. */
function entrants(state: TournamentState): string[] {
  return state.matches
    .filter((_, index) => roundOfMatch(index) === 0)
    .flatMap((match) => [match.sides[0] ?? '', match.sides[1] ?? '']);
}

describe('createTournament', () => {
  it('seats the player and seven distinct roster fighters, the same for the same seed', () => {
    const state = createTournament(CONFIG);
    const seated = entrants(state);
    expect(seated).toHaveLength(BRACKET_SIZE);
    expect(new Set(seated).size).toBe(BRACKET_SIZE);
    expect(seated).toContain('mody');
    expect(createTournament(CONFIG)).toEqual(state);
    expect(entrants(createTournament({ ...CONFIG, seed: 43 }))).not.toEqual(seated);
    expect(state.matches).toHaveLength(BRACKET_MATCHES);
  });

  it('accepts a custom fighter as the player', () => {
    const state = createTournament({ ...CONFIG, playerId: 'custom-abc' });
    expect(entrants(state)).toContain('custom-abc');
    expect(playerMatchIndex(state)).not.toBeNull();
  });

  it('refuses a roster too small to fill the bracket', () => {
    expect(() => createTournament({ ...CONFIG, roster: ['mody', 'cyber'] })).toThrow(
      TournamentRosterError,
    );
  });

  it('settles the other quarter-finals and leaves only the player waiting', () => {
    const state = createTournament(CONFIG);
    const index = playerMatchIndex(state);
    expect(index).not.toBeNull();
    state.matches.forEach((match, matchIndex) => {
      if (roundOfMatch(matchIndex) > 0) return;
      if (matchIndex === index) expect(match.winner).toBeNull();
      else expect(match.winner).not.toBeNull();
    });
  });
});

describe('recordPlayerMatch', () => {
  it('advances the right winners into the right slots', () => {
    const state = recordPlayerMatch(deepFreeze(createTournament(CONFIG)), true);
    for (let index = 0; index < 4; index++) {
      const match = state.matches[index];
      const winnerSide = match?.winner;
      expect(winnerSide).not.toBeNull();
      const winnerId = match?.sides[winnerSide ?? 0];
      const parent = state.matches[4 + Math.trunc(index / 2)];
      expect(parent?.sides[index % 2]).toBe(winnerId);
    }
    expect(playerMatchIndex(state)).toBeGreaterThanOrEqual(4);
  });

  it('crowns a player who wins three matches, with all seven decided', () => {
    const state = playOut(createTournament(CONFIG), true);
    expect(state.status).toBe('champion');
    expect(state.beaten).toHaveLength(3);
    expect(state.matches.filter((match) => match.winner !== null)).toHaveLength(BRACKET_MATCHES);
    const final = state.matches[BRACKET_MATCHES - 1];
    expect(final?.sides[final.winner ?? 0]).toBe('mody');
    expect(playerMatchIndex(state)).toBeNull();
  });

  it('ends the run when the player is eliminated, and still finishes the bracket', () => {
    const state = recordPlayerMatch(createTournament(CONFIG), false);
    expect(state.status).toBe('eliminated');
    expect(state.beaten).toHaveLength(0);
    expect(playerMatchIndex(state)).toBeNull();
    expect(state.matches.filter((match) => match.winner !== null)).toHaveLength(BRACKET_MATCHES);
    const final = state.matches[BRACKET_MATCHES - 1];
    expect(final?.sides[final.winner ?? 0]).not.toBe('mody');
    expect(recordPlayerMatch(state, true)).toEqual(state);
  });

  it('records who the player beat and on what tier', () => {
    const first = createTournament(CONFIG);
    const index = playerMatchIndex(first) ?? 0;
    const sides = first.matches[index]?.sides ?? [];
    const opponent = sides[0] === 'mody' ? sides[1] : sides[0];
    const next = recordPlayerMatch(first, true);
    expect(next.beaten).toEqual([{ fighterId: opponent, difficulty: 'mla' }]);
  });

  it('is deterministic over a whole run', () => {
    const play = (): TournamentState => playOut(createTournament(CONFIG), true);
    expect(play()).toEqual(play());
  });
});

describe('difficulty by round', () => {
  it('climbs one tier a round from the pick', () => {
    let state = createTournament({ ...CONFIG, difficulty: 'panchayat' });
    const tiers = [playerMatchTier(state)];
    state = recordPlayerMatch(state, true);
    tiers.push(playerMatchTier(state));
    state = recordPlayerMatch(state, true);
    tiers.push(playerMatchTier(state));
    expect(tiers).toEqual(['panchayat', 'mla', 'mla']);
  });

  it('keeps a Panchayat pick gentle: it never rises past MLA', () => {
    let state = createTournament({ ...CONFIG, difficulty: 'panchayat' });
    const tiers = [playerMatchTier(state)];
    for (let round = 0; round < 2; round++) {
      state = recordPlayerMatch(state, true);
      tiers.push(playerMatchTier(state));
    }
    expect(tiers).not.toContain('cm');
    expect(tiers).not.toContain('pm');
  });

  it('climbs one tier a round from MLA, capped at PM', () => {
    let state = createTournament({ ...CONFIG, difficulty: 'mla' });
    const tiers = [playerMatchTier(state)];
    state = recordPlayerMatch(state, true);
    tiers.push(playerMatchTier(state));
    state = recordPlayerMatch(state, true);
    tiers.push(playerMatchTier(state));
    expect(tiers).toEqual(['mla', 'cm', 'pm']);
  });

  it('stops at PM', () => {
    let state = createTournament({ ...CONFIG, difficulty: 'cm' });
    const tiers = [playerMatchTier(state)];
    state = recordPlayerMatch(state, true);
    tiers.push(playerMatchTier(state));
    state = recordPlayerMatch(state, true);
    tiers.push(playerMatchTier(state));
    expect(tiers).toEqual(['cm', 'pm', 'pm']);
    expect(playerMatchTier(recordPlayerMatch(state, true))).toBeNull();
  });
});

describe('fairness across parties', () => {
  it('seats and crowns every roster fighter about equally often across seeds', () => {
    const seats = new Map<string, number>();
    const titles = new Map<string, number>();
    for (let seed = 0; seed < FAIRNESS_SEEDS; seed++) {
      const start = createTournament({ ...CONFIG, seed, playerId: 'custom-abc' });
      for (const id of entrants(start)) seats.set(id, (seats.get(id) ?? 0) + 1);
      const over = recordPlayerMatch(start, false);
      const final = over.matches[BRACKET_MATCHES - 1];
      const champion = final?.sides[final.winner ?? 0] ?? '';
      titles.set(champion, (titles.get(champion) ?? 0) + 1);
    }
    const expectedSeats = (FAIRNESS_SEEDS * (BRACKET_SIZE - 1)) / ROSTER.length;
    const expectedTitles = FAIRNESS_SEEDS / ROSTER.length;
    for (const id of ROSTER) {
      expect(seats.get(id) ?? 0).toBeGreaterThan(expectedSeats * 0.85);
      expect(seats.get(id) ?? 0).toBeLessThan(expectedSeats * 1.15);
      expect(titles.get(id) ?? 0).toBeGreaterThan(expectedTitles * 0.6);
      expect(titles.get(id) ?? 0).toBeLessThan(expectedTitles * 1.4);
    }
  });

  it('gives a higher form the better chance, but never a sure thing', () => {
    let upsets = 0;
    let decided = 0;
    for (let seed = 0; seed < FAIRNESS_SEEDS; seed++) {
      const state = createTournament({ ...CONFIG, seed });
      state.matches.forEach((match, index) => {
        if (roundOfMatch(index) > 0 || match.winner === null) return;
        const [first, second] = match.sides;
        const firstForm = state.forms[first ?? ''] ?? 0;
        const secondForm = state.forms[second ?? ''] ?? 0;
        if (firstForm === secondForm) return;
        decided += 1;
        const favourite = firstForm > secondForm ? 0 : 1;
        if (match.winner !== favourite) upsets += 1;
      });
    }
    expect(upsets).toBeGreaterThan(0);
    expect(upsets).toBeLessThan(decided / 2);
  });
});
