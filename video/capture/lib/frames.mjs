/**
 * Frame-exact capture: each frame moves virtual time on by one 30 fps frame (two 60 Hz game ticks),
 * reads the match and the fighters' screen positions, and saves a JPEG. A per-frame hook runs first,
 * so a shot can press keys or stage state at exact ticks. Also pumps loading on virtual time.
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const FPS = 30;
/**
 * One frame of virtual time, in ms. A hair over 1000/30 so the game's integer clock always finds
 * exactly two 60 Hz ticks due (trunc(33.3334 * 60) = 2000), never one or three.
 */
export const FRAME_MS = 33.3334;
/** Virtual ms per pump while menus and loading run, about one 60 Hz display frame. */
const PUMP_MS = 16.6667;
/** Real ms to wait between pumps, so promises, timers and workers get a turn. */
const PUMP_REAL_WAIT_MS = 4;
const PUMP_LIMIT = 6000;
export const JPEG_QUALITY = 92;
/** Head-top height of the tallest fighter above its feet, in scene units (render/cameraFraming.ts). */
const HEAD_TOP_SCENE = 2.8;
/** Face centre height above the feet, as a share of the head-top height; measured on frames (0.65-0.72). */
const FACE_SHARE = 0.7;
const WORLD_UNITS_PER_SCENE_UNIT = 100;
const CAMERA_TILT_RAD = (27 * Math.PI) / 180;
const TAN_HALF_FOV = Math.tan((36 * Math.PI) / 360);

/** Empties (or makes) a clip's frame folder. */
export function freshFolder(dir) {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) rmSync(join(dir, name), { force: true });
}

/** Runs virtual time in small steps until test(page) is true; for loading and menus. */
export async function pumpUntil(page, test, label) {
  for (let i = 0; i < PUMP_LIMIT; i++) {
    if (await test()) return;
    await page.evaluate((ms) => window.__vt.step(ms), PUMP_MS);
    await page.waitForTimeout(PUMP_REAL_WAIT_MS);
  }
  throw new Error(`Timed out pumping until: ${label}`);
}

/** Pumps a number of virtual frames, without capturing. */
export async function pumpFrames(page, count) {
  for (let i = 0; i < count; i++) {
    await page.evaluate((ms) => window.__vt.step(ms), FRAME_MS);
    await page.waitForTimeout(PUMP_REAL_WAIT_MS);
  }
}

/**
 * Converts a projected feet point (-1..1, y up) to image fractions (0..1, y down) and adds a
 * face estimate straight above it: the vertical body projects through the 27 degree tilt.
 */
export function screenOf(feet, liftWorld) {
  if (feet === undefined || feet === null) return null;
  const lift = liftWorld / WORLD_UNITS_PER_SCENE_UNIT;
  const upward = feet.y * feet.depth * TAN_HALF_FOV;
  const at = (height) => {
    const rise = upward + (lift + height) * Math.cos(CAMERA_TILT_RAD);
    const depth = feet.depth - (lift + height) * Math.sin(CAMERA_TILT_RAD);
    return (1 - rise / (depth * TAN_HALF_FOV)) / 2;
  };
  const feetY = at(0);
  const headTopY = at(HEAD_TOP_SCENE);
  return {
    x: (feet.x + 1) / 2,
    feetY,
    faceY: at(HEAD_TOP_SCENE * FACE_SHARE),
    headTopY,
    bodyHeight: feetY - headTopY,
  };
}

/** Reads what the log needs from the page after a step. */
function readFrame(seenEvents) {
  const hooks = window.__neta;
  const state = hooks.getState();
  const log = hooks.eventLog();
  const events = log.slice(seenEvents);
  return {
    eventCount: log.length,
    events,
    feet: hooks.feetOnScreen(),
    state:
      state === null
        ? null
        : {
            tick: state.tick,
            phase: state.phase,
            rules: state.rules.kind,
            fighters: state.fighters.map((f) => ({
              id: f.id,
              x: f.x,
              y: f.y,
              z: f.z,
              health: f.health,
              maxHealth: f.maxHealth,
              action: f.action,
              super: f.super,
              special: f.special,
            })),
          },
  };
}

/** Keeps only the events the log cares about, in a compact form. */
function compactEvents(events) {
  const kept = ['hit', 'block', 'perfectBlock', 'ko', 'specialStart', 'superStart',
    'itemPickup', 'itemSpent', 'tableBreak', 'floorWarning', 'floorShrink', 'roundEnd', 'matchEnd'];
  return events
    .filter((event) => kept.includes(event.type))
    .map((event) => {
      const { x: _x, y: _y, z: _z, ...rest } = event;
      return rest;
    });
}

/**
 * Captures count frames into dir. hook(frameIndex, snapshot) runs before each step with the last
 * snapshot (null on the first). Returns the per-frame records.
 */
export async function captureFrames(page, { dir, count, hook, scale }) {
  freshFolder(dir);
  const records = [];
  let seen = await page.evaluate(() => window.__neta.eventLog().length);
  let last = null;
  for (let i = 0; i < count; i++) {
    if (hook) await hook(i, last);
    await page.evaluate((ms) => window.__vt.step(ms), FRAME_MS);
    const read = await page.evaluate(readFrame, seen);
    seen = read.eventCount;
    const name = `${String(i + 1).padStart(4, '0')}.jpg`;
    await page.screenshot({
      path: join(dir, name),
      type: 'jpeg',
      quality: JPEG_QUALITY,
      scale: scale ?? 'device',
    });
    const fighters = (read.state?.fighters ?? []).map((fighter, side) => ({
      ...fighter,
      screen: screenOf(read.feet[side], fighter.y),
    }));
    last = { index: i, tick: read.state?.tick ?? null, phase: read.state?.phase ?? null, fighters, events: read.events };
    records.push({ frame: i + 1, file: name, tick: last.tick, phase: last.phase,
      rules: read.state?.rules ?? null, fighters, events: compactEvents(read.events) });
  }
  return records;
}
