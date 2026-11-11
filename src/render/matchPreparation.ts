/**
 * Gets a match view ready in short steps with waits between, so a loading screen can show and nothing
 * stalls: maps painted off the main thread, the reflection map filtered, the arena and fighters built,
 * then every program linked and everything uploaded. The same steps rehearse a match in idle time, at
 * the slower pace the idle gate sets.
 */

import type { ArenaId } from '../core/matchTypes';
import type { RulesKind } from '../core/modes/modeTypes';
import type { FighterVisual } from '../core/types';
import { type Arena, arenaLights, shelveArena, takeArena } from './arena';
import { AVATAR_WAIT_MS, avatarWithin, requestAvatars } from './avatarLoader';
import { createFighterRig } from './fighterRigs';
import { latchHeadsAheadShut } from './headsAhead';
import { holdArenaMaps, paintArenaMaps } from './mapCache';
import { MatchView } from './matchView';
import { pixelRatioFor, type QualityConfig } from './quality';
import { activeQuality } from './qualitySetting';
import type { RendererHost } from './rendererHost';
import type { FighterRig } from './rig';
import { buildNextHeadStep } from './rigFace';
import { noteStartProgress } from './startProgress';
import { liveViewport } from './viewportWatch';
import { PROMPT_PACING, type WarmPacing } from './warmScene';

/** Most time heads take before giving way, in ms: long enough that waits do not add up on a slow phone. */
const HEAD_SLICE_MS = 40;

/** What a match needs from the renderer's point of view. */
export interface MatchViewRequest {
  host: RendererHost;
  visuals: readonly [FighterVisual, FighterVisual];
  /** Whose the visuals are, so fighters with a 3D model are drawn from it; null draws built figures. */
  fighterIds: readonly [string, string] | null;
  arenaId: ArenaId;
  hasScreenKeys: boolean;
  /** True when each player has a set of keys while on touch. */
  twoPlayerKeys: boolean;
  isTouch(): boolean;
  rules: RulesKind | null;
  /** True when idle time is only practising a match, which leaves heads being built ahead alone. */
  rehearsal?: boolean;
}

/** Builds a fighter's sculpted head in short steps with waits between, so the rig after it is quick. */
async function prepareHeadOf(visual: FighterVisual, pacing: WarmPacing): Promise<void> {
  if (visual.face === undefined) return;
  let since = performance.now();
  while (buildNextHeadStep(visual.face, visual.palette)) {
    if (performance.now() - since < HEAD_SLICE_MS) continue;
    await pacing.pace();
    since = performance.now();
  }
}

/**
 * Waits for the two fighters' 3D models, each up to a limit; one that fails or is late is drawn as its
 * built figure. Rehearsals skip this, so idle time never fetches a model nobody chose.
 */
async function waitForAvatars(request: MatchViewRequest): Promise<void> {
  const ids = request.fighterIds;
  if (ids === null || request.rehearsal === true) return;
  await Promise.all(ids.map((id) => avatarWithin(id, AVATAR_WAIT_MS)));
  noteStartProgress();
}

/** Builds the second fighter and the view around them; a stop lets go of what was made so far. */
async function buildView(
  request: MatchViewRequest,
  pacing: WarmPacing,
  first: FighterRig,
  arena: Arena,
  builtAt: QualityConfig,
): Promise<MatchView> {
  try {
    await pacing.pace();
    const second = createFighterRig(request.fighterIds?.[1] ?? null, request.visuals[1]);
    try {
      await pacing.pace();
      return new MatchView({ ...request, rigs: [first, second], arena, builtAt });
    } catch (error) {
      second.dispose();
      throw error;
    }
  } catch (error) {
    first.dispose();
    shelveArena(request.arenaId, builtAt, arena);
    throw error;
  }
}

/** Builds a match view and gets it ready to draw without a stall. */
export async function prepareMatchView(
  request: MatchViewRequest,
  pacing: WarmPacing = PROMPT_PACING,
): Promise<MatchView> {
  const { arenaId } = request;
  if (request.rehearsal !== true) latchHeadsAheadShut();
  const builtAt = activeQuality();
  const letGoOfMaps = holdArenaMaps(arenaId, builtAt.textureSize);
  try {
    return await buildAndWarm(request, pacing, builtAt);
  } finally {
    letGoOfMaps();
  }
}

/** The steps of a match view, from painted maps to a view ready to draw. */
async function buildAndWarm(
  request: MatchViewRequest,
  pacing: WarmPacing,
  builtAt: QualityConfig,
): Promise<MatchView> {
  const { host, arenaId, visuals } = request;
  const { pace } = pacing;
  if (request.fighterIds !== null && request.rehearsal !== true) requestAvatars(request.fighterIds);
  await paintArenaMaps(arenaId, builtAt.textureSize);
  await pace();
  const { width, height } = liveViewport();
  host.fit(width, height, pixelRatioFor(builtAt, window.devicePixelRatio));
  await pace();
  await host.prepareEnvironment(arenaLights(arenaId).studio);
  await pace();
  const arena = await takeArena(arenaId, builtAt, pace);
  await pace();
  await prepareHeadOf(visuals[0], pacing);
  await prepareHeadOf(visuals[1], pacing);
  await waitForAvatars(request);
  const first = createFighterRig(request.fighterIds?.[0] ?? null, visuals[0]);
  const view = await buildView(request, pacing, first, arena, builtAt);
  try {
    await pace();
    await view.warm(pacing);
    return view;
  } catch (error) {
    view.dispose();
    throw error;
  }
}
