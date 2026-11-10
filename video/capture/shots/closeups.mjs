/**
 * Close-ups, 3 s per fighter: the select screen's portrait stage, which renders one fighter large in
 * its idle pose. Player 1's cursor rests on the fighter; the screen's text and roster bar are hidden
 * so only the 3D portrait shows (the right pedestal still holds the rival "?", for the editor to crop).
 */
import { captureFrames, FPS, pumpFrames } from '../lib/frames.mjs';
import { moveCursor, openVersusAiSelect } from '../lib/menu.mjs';
import { summarise } from '../lib/summary.mjs';

const SECONDS = 3;
/** Hides the select screen's DOM overlays; the WebGL portrait underneath is untouched. */
const HIDE_OVERLAYS = `.screen-select .select-bar, .screen-select .dossier, .screen-select .roster,
  .screen-select .select-note, #disclaimer, footer { visibility: hidden !important; }`;
/**
 * Where the portrait fighter sits, as image fractions (x from the left, y from the top), measured by
 * eye on the captured frames; the portrait camera is fixed, so it holds for all six.
 */
const PORTRAIT_BOX = { x: 0.385, headTopY: 0.115, faceY: 0.22, feetY: 0.69 };
/** Frames the portrait settles for after the cursor lands, before capture. */
const SETTLE_FRAMES = 20;

/** Builds one fighter's close-up shot. */
function closeupShot(id, seed) {
  return {
    name: `closeup-${id}`,
    seed,
    featured: [id],
    async run(page, dir) {
      await openVersusAiSelect(page, 'Classic', 'Panchayat');
      await moveCursor(page, 0, id);
      await page.addStyleTag({ content: HIDE_OVERLAYS });
      await page.evaluate(() => window.__vt.enable());
      await pumpFrames(page, SETTLE_FRAMES);
      const records = await captureFrames(page, { dir, count: SECONDS * FPS });
      for (const record of records) record.portrait = { id, ...PORTRAIT_BOX };
      return { records, summary: { ...summarise(records), portrait: { id, ...PORTRAIT_BOX } } };
    },
  };
}

export const CLOSEUP_SHOTS = ['mody', 'rahool', 'shaw', 'kejri', 'akhil', 'maya'].map((id, i) =>
  closeupShot(id, 500 + i),
);
