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
import { paintArenaMaps } from './mapCache';
import { MatchView } from './matchView';
import { pixelRatioFor, type QualityConfig } from './quality';
import { activeQuality } from './qualitySetting';
import type { RendererHost } from './rendererHost';
import { createRig, type FighterRig } from './rig';
import { liveViewport } from './viewportWatch';
import { PROMPT_PACING, type WarmPacing } from './warmScene';

/** What a match needs from the renderer's point of view. */
export interface MatchViewRequest {
  host: RendererHost;
  visuals: readonly [FighterVisual, FighterVisual];
  arenaId: ArenaId;
  hasScreenKeys: boolean;
  isTouch(): boolean;
  rules: RulesKind | null;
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
    const second = createRig(request.visuals[1]);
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
  const { host, arenaId, visuals } = request;
  const { pace } = pacing;
  const builtAt = activeQuality();
  await paintArenaMaps(arenaId, builtAt.textureSize);
  await pace();
  const { width, height } = liveViewport();
  host.fit(width, height, pixelRatioFor(builtAt, window.devicePixelRatio));
  await pace();
  await host.prepareEnvironment(arenaLights(arenaId).studio);
  await pace();
  const arena = await takeArena(arenaId, builtAt, pace);
  await pace();
  const first = createRig(visuals[0]);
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
