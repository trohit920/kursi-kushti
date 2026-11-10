/**
 * Fight 2, TLC: Shaw Saheb vs Muffler Kejri in the assembly hall, 14 s, both driven by keys through
 * the real 2 Players menus. A chair lies at Shaw's feet and a ladder at Kejri's, so each fights armed;
 * a table is set behind Kejri before Shaw's second combo for a knock-through. Kejri answers each time.
 */
import { createDuel } from '../lib/duel.mjs';
import { closePlacement, runFightShot } from '../lib/fightShot.mjs';
import { startHotseatMatch } from '../lib/menu.mjs';

/** Frame at which a table is set down behind Kejri. */
const TABLE_FRAME = 186;
/** Distance behind Kejri the table goes, in world units. */
const TABLE_OFFSET = 85;
const BEATS = [
  { at: 6, len: 40, by: 0, move: 'combo', guard: 'open' },
  { at: 50, len: 40, by: 1, move: 'combo', guard: 'open' },
  { at: 94, len: 34, by: 0, move: 'single', guard: 'block' },
  { at: 132, len: 50, by: 1, move: 'combo', guard: 'open' },
  { at: 188, len: 46, by: 0, move: 'combo', guard: 'open' },
  { at: 238, len: 44, by: 1, move: 'combo', guard: 'open' },
  { at: 286, len: 36, by: 0, move: 'kick', guard: 'open' },
  { at: 326, len: 44, by: 1, move: 'combo', guard: 'open' },
  { at: 374, len: 46, by: 0, move: 'single', guard: 'open' },
];

export default {
  name: 'fight-tlc',
  seed: 202,
  arena: 'assemblyHall',
  pair: ['shaw', 'kejri'],
  run(page, dir) {
    const placement = closePlacement(220);
    return runFightShot(page, dir, {
      start: (p) => startHotseatMatch(p, { matchTypeName: 'TLC', pair: this.pair }),
      seconds: 14,
      placement,
      startPatch: {
        rulesPatch: {
          ticksToSpawn: 900,
          addItems: [
            { kind: 'chair', x: placement[0].x + 10, z: placement[0].z },
            { kind: 'ladder', x: placement[1].x - 10, z: placement[1].z },
          ],
        },
      },
      drive: (p) => createDuel(p, BEATS),
      cue: (frame, snapshot) => {
        if (frame !== TABLE_FRAME || snapshot === null) return null;
        const [me, foe] = snapshot.fighters;
        const side = Math.sign(foe.x - me.x) || 1;
        return { rulesPatch: { addItems: [{ kind: 'table', x: foe.x + side * TABLE_OFFSET, z: foe.z }] } };
      },
    });
  },
};
