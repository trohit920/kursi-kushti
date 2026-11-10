/**
 * Fight 1, Classic: Mitron Mody vs Yatra Rahool at the rally ground, 14 s, two players driven by
 * keys through the real 2 Players menus. A combo each, a block, a special whose ground warning is
 * sidestepped, and the clip leaves on a clean hit. Health is kept up, so nobody falls.
 */
import { createDuel } from '../lib/duel.mjs';
import { runFightShot } from '../lib/fightShot.mjs';
import { startHotseatMatch } from '../lib/menu.mjs';

const BEATS = [
  { at: 6, len: 40, by: 0, move: 'combo', guard: 'open' },
  { at: 50, len: 40, by: 1, move: 'combo', guard: 'open' },
  { at: 94, len: 34, by: 0, move: 'single', guard: 'block' },
  { at: 130, len: 60, by: 1, move: 'special', guard: 'dodge' },
  { at: 196, len: 40, by: 0, move: 'combo', guard: 'open' },
  { at: 240, len: 40, by: 1, move: 'combo', guard: 'open' },
  { at: 284, len: 36, by: 0, move: 'kick', guard: 'open' },
  { at: 324, len: 40, by: 1, move: 'single', guard: 'open' },
  { at: 368, len: 52, by: 0, move: 'combo', guard: 'open' },
];

export default {
  name: 'fight-classic',
  seed: 101,
  arena: 'rallyGround',
  pair: ['mody', 'rahool'],
  run(page, dir) {
    return runFightShot(page, dir, {
      start: (p) => startHotseatMatch(p, { matchTypeName: 'Classic', pair: this.pair }),
      seconds: 14,
      drive: (p) => createDuel(p, BEATS),
    });
  },
};
