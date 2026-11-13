// Turns the capture log into smoothed per-frame crop tracks so each shot follows the fighters' faces.
// Usage: node scripts/focus.mjs  -> src/timeline/focus.json  {clip: [[cx, cy, zoom], ...]}
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The logged face height reads about 0.03 high (capture report); this corrects it. */
const FACE_Y_CORRECTION = 0.03;
/** Put faces in the upper third of the crop: the centre sits this far below the face, in crop heights. */
const FACE_TO_CENTRE_CROPS = 0.12;
const MAX_ZOOM = 2.6;
const MIN_ZOOM = 1.15;
/** Horizontal room kept around the pair, as a fraction of the frame width. */
const SIDE_MARGIN = 0.2;
/** Close-up portraits: zoom on the fixed portrait position, so the model's big head fills most of the crop. */
const PORTRAIT_ZOOM = 2.1;
/** The crop centre sits this far below the logged face, in image heights, to keep the head top in. */
const PORTRAIT_FACE_TO_CENTRE = 0.01;
/** Moving-average half width in frames, to keep the crop steady. */
const SMOOTH_HALF = 7;

/** Raw crop for one frame of a fight-style clip. */
function fightFocus(frame) {
  const screens = frame.fighters.map((fighter) => fighter.screen);
  const xs = screens.map((s) => s.x);
  const separation = Math.max(...xs) - Math.min(...xs);
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 1 / (separation + SIDE_MARGIN)));
  const faceY = Math.min(...screens.map((s) => s.faceY)) + FACE_Y_CORRECTION;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  return [cx, faceY + FACE_TO_CENTRE_CROPS / zoom, zoom];
}

/** Raw crop for a close-up portrait frame. */
function portraitFocus(frame) {
  const p = frame.portrait;
  return [p.x, p.faceY + PORTRAIT_FACE_TO_CENTRE, PORTRAIT_ZOOM];
}

/** Centred moving average over each of the three columns. */
function smooth(track) {
  return track.map((_, i) => {
    const window = track.slice(Math.max(0, i - SMOOTH_HALF), i + SMOOTH_HALF + 1);
    return [0, 1, 2].map((k) => Number((window.reduce((sum, row) => sum + row[k], 0) / window.length).toFixed(4)));
  });
}

function main() {
  const log = JSON.parse(readFileSync(resolve(ROOT, 'capture', 'log.json'), 'utf8'));
  const out = {};
  for (const [name, clip] of Object.entries(log.clips)) {
    const raw = clip.frames.map((frame) => {
      if (frame.portrait) return portraitFocus(frame);
      if (frame.fighters?.length === 2) return fightFocus(frame);
      return [0.5, 0.5, 1];
    });
    out[name] = smooth(raw);
  }
  writeFileSync(resolve(ROOT, 'src', 'timeline', 'focus.json'), `${JSON.stringify(out)}\n`);
  console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length} zoom ${v[0][2]}-${v[v.length - 1][2]}`).join('\n'));
}

main();
