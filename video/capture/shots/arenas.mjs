/**
 * The other three match types, 3 s of action each in their own arenas: Rally Rumble, Last Man
 * Standing and Tournament. Last Man Standing is a two-player mode, so it is a choreographed trade
 * through the real menus. Rally and Tournament are one-player modes: the hooks start them against the
 * AI, and player 1 gives up its lead so the AI gets its hits in. Pairs are cross-party and varied.
 */
import { createDuel } from '../lib/duel.mjs';
import { closePlacement, runFightShot } from '../lib/fightShot.mjs';
import { startHotseatMatch } from '../lib/menu.mjs';

const SECONDS = 3;
const TRADE = [
  { at: 2, len: 26, by: 0, move: 'combo', guard: 'open' },
  { at: 30, len: 28, by: 1, move: 'combo', guard: 'open' },
  { at: 60, len: 30, by: 0, move: 'single', guard: 'open' },
];

/** Builds a one-player arena shot against the AI. */
function aiArenaShot(name, seed, arena, pair, leadFrames) {
  return {
    name,
    seed,
    arena,
    pair,
    run(page, dir) {
      return runFightShot(page, dir, {
        arena,
        pair,
        seconds: SECONDS,
        leadFrames,
        placement: closePlacement(150),
      });
    },
  };
}

const lastman = {
  name: 'arena-lastman',
  seed: 402,
  arena: 'countingHall',
  pair: ['maya', 'rahool'],
  run(page, dir) {
    return runFightShot(page, dir, {
      start: (p) => startHotseatMatch(p, { matchTypeName: 'Last Man Standing', pair: this.pair }),
      seconds: SECONDS,
      placement: closePlacement(150),
      drive: (p) => createDuel(p, TRADE),
    });
  },
};

export const ARENA_SHOTS = [
  aiArenaShot('arena-rally', 401, 'packedRally', ['kejri', 'shaw'], 0),
  lastman,
  aiArenaShot('arena-tournament', 403, 'debateStudio', ['akhil', 'mody'], 0),
];
