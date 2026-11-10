/**
 * Fight 3, No Man Standing: Lal Topi Akhil vs Maya Behen on the monsoon stage, 14 s, both driven by
 * keys through the real 2 Players menus. The floor's first shrink is brought forward so its warning
 * and step land in the clip's last seconds. Akhil perfect-blocks Maya, and near the end Maya's super
 * winds up and lands. Health is kept up, so nobody falls.
 */
import { createDuel } from '../lib/duel.mjs';
import { runFightShot } from '../lib/fightShot.mjs';
import { startHotseatMatch } from '../lib/menu.mjs';

/**
 * Ticks to the first shrink at the clip's start: the step lands at 13 s and its 4 s warning at 9 s.
 * Kept late on purpose: once the floor's edge is in play the camera pulls back to frame it, so the
 * first nine seconds stay close on the faces and the super plays out over the warning.
 */
const FIRST_SHRINK_TICKS = 780;
const BEATS = [
  { at: 6, len: 40, by: 0, move: 'combo', guard: 'open' },
  { at: 50, len: 40, by: 1, move: 'combo', guard: 'open' },
  { at: 94, len: 36, by: 1, move: 'single', guard: 'perfect' },
  { at: 134, len: 46, by: 0, move: 'combo', guard: 'open' },
  { at: 184, len: 44, by: 1, move: 'combo', guard: 'open' },
  { at: 232, len: 36, by: 0, move: 'kick', guard: 'open' },
  { at: 272, len: 40, by: 1, move: 'single', guard: 'block' },
  { at: 314, len: 106, by: 1, move: 'super', guard: 'open' },
];

export default {
  name: 'fight-nomans',
  seed: 303,
  arena: 'monsoonStage',
  pair: ['akhil', 'maya'],
  run(page, dir) {
    return runFightShot(page, dir, {
      start: (p) => startHotseatMatch(p, { matchTypeName: 'No Man Standing', pair: this.pair }),
      seconds: 14,
      startPatch: { rulesPatch: { ticksToStep: FIRST_SHRINK_TICKS } },
      drive: (p) => createDuel(p, BEATS),
    });
  },
};
