/**
 * The roster, 4 s: the real Versus AI fighter select screen with the full roster bar, the cursor
 * stepping across the six featured fighters so the portrait stage changes with each. Menus are reached
 * on real time; the 4 s run on virtual time, with each cursor step on an exact frame.
 */
import { captureFrames, FPS, pumpFrames } from '../lib/frames.mjs';
import { moveCursor, openVersusAiSelect } from '../lib/menu.mjs';
import { summarise } from '../lib/summary.mjs';

const SECONDS = 4;
/** Roster order of the tiles the cursor visits (left to right on the bar), one step per entry. */
const STEP_FRAMES = [14, 30, 46, 62, 78, 94];
const SETTLE_FRAMES = 15;

export default {
  name: 'roster',
  seed: 600,
  featured: ['mody', 'rahool', 'kejri', 'akhil', 'roach', 'maya', 'shaw'],
  async run(page, dir) {
    await openVersusAiSelect(page, 'Classic', 'Panchayat');
    await moveCursor(page, 0, 'mody');
    await page.evaluate(() => window.__vt.enable());
    await pumpFrames(page, SETTLE_FRAMES);
    const hook = async (frame) => {
      if (STEP_FRAMES.includes(frame)) await page.keyboard.press('KeyD');
    };
    const records = await captureFrames(page, { dir, count: SECONDS * FPS, hook });
    const cursor = await page.evaluate(() => document.querySelector('.tile.cursor-first .tile-name')?.textContent);
    return { records, summary: { ...summarise(records), cursorEndsOn: cursor } };
  },
};
