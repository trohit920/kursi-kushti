/**
 * The shared recipe of a gameplay shot: start a staged match on virtual time, place the fighters,
 * run the scripted player 1 against the game's AI while capturing frames, and keep health topped up
 * so nobody falls. Shots pass only what differs: arena, pair, rules, timings and staging cues.
 */
import { captureFrames, FPS, pumpFrames } from './frames.mjs';
import { patchState, startStagedMatch } from './match.mjs';
import { createPilot } from './pilot.mjs';
import { summarise } from './summary.mjs';

/** Health share below which a fighter is quietly topped back up, so no clip shows a knockout. */
const HEALTH_FLOOR_SHARE = 0.45;
/** Health share a topped-up fighter is set back to. */
const HEALTH_REFILL_SHARE = 0.6;
/** Default gap the fighters are placed apart at the first fighting tick, in world units. */
const STAGE_GAP = 170;
const ARENA_MID_X = 800;
const ARENA_MID_Z = 450;

/** Places the fighters close together, centred, facing each other. */
export function closePlacement(gap = STAGE_GAP, z = ARENA_MID_Z) {
  return [
    { x: ARENA_MID_X - gap / 2, z, facing: 1, facingX: 1000, facingZ: 0 },
    { x: ARENA_MID_X + gap / 2, z, facing: -1, facingX: -1000, facingZ: 0 },
  ];
}

/** Refills anyone below the floor, as a patch; null when nobody needs it. */
function refillPatch(snapshot) {
  if (snapshot === null) return null;
  let needed = false;
  const fighters = snapshot.fighters.map((fighter) => {
    if (fighter.health >= fighter.maxHealth * HEALTH_FLOOR_SHARE) return {};
    needed = true;
    return { health: Math.round(fighter.maxHealth * HEALTH_REFILL_SHARE) };
  });
  return needed ? { fighters } : null;
}

/**
 * Runs one fight shot. options: { start(page), seconds, placement, startPatch, leadFrames,
 * drive(page) -> hook(frame, snapshot) -> patch | null, cue(frame, snapshot) -> patch | null }.
 * start defaults to an AI match through the hooks (arena, pair, rules); drive defaults to the
 * scripted player 1 against the AI (modeAt). Returns { records, summary }.
 */
export async function runFightShot(page, dir, options) {
  if (options.start) await options.start(page);
  else await startStagedMatch(page, options);
  const placement = options.placement ?? closePlacement();
  await patchState(page, { fighters: placement, ...(options.startPatch ?? {}) });
  await pumpFrames(page, options.leadFrames ?? 0);
  const drive = options.drive?.(page) ?? pilotDriver(page, options.modeAt);
  const count = Math.round(options.seconds * FPS);
  const hook = async (frame, snapshot) => {
    const cue = options.cue?.(frame, snapshot) ?? null;
    if (cue !== null) await patchState(page, cue);
    const refill = refillPatch(snapshot);
    if (refill !== null) await patchState(page, refill);
    const driven = await drive(frame, snapshot);
    if (driven) await patchState(page, driven);
  };
  const records = await captureFrames(page, { dir, count, hook });
  return { records, summary: summarise(records) };
}

/** Wraps the scripted player 1 as a driver that never patches state. */
function pilotDriver(page, modeAt) {
  const pilot = createPilot(page, modeAt);
  return async (frame, snapshot) => {
    await pilot(frame, snapshot);
    return null;
  };
}
