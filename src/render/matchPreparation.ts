/**
 * Gets a match view ready in short steps with waits between, so a loading screen can show and nothing
 * stalls: maps painted off the main thread, the reflection map filtered, the arena and fighters built,
 * then every program linked and everything uploaded. The same steps rehearse a match in idle time.
 */

import type { ArenaId } from '../core/matchTypes';
import type { RulesKind } from '../core/modes/modeTypes';
import type { FighterVisual } from '../core/types';
import { arenaLights, paintArenaMaps, takeArena } from './arena';
import { WEAVE_SIZE } from './figureMaterial';
import { MatchView } from './matchView';
import { activeQuality } from './qualitySetting';
import type { RendererHost } from './rendererHost';
import { paintAhead } from './surfaceTextures';
import { giveWay } from './warmScene';

/** What a match needs from the renderer's point of view. */
export interface MatchViewRequest {
  host: RendererHost;
  visuals: readonly [FighterVisual, FighterVisual];
  arenaId: ArenaId;
  hasScreenKeys: boolean;
  isTouch(): boolean;
  rules: RulesKind | null;
}

/** Everything that can be painted ahead of a match, before the first object is made. */
export async function prepareSurfaces(arenaId: ArenaId): Promise<void> {
  await Promise.all([paintArenaMaps(arenaId, activeQuality()), paintAhead('weave', WEAVE_SIZE)]);
}

/** Builds a match view and gets it ready to draw without a stall. */
export async function prepareMatchView(request: MatchViewRequest): Promise<MatchView> {
  const { host, arenaId } = request;
  await prepareSurfaces(arenaId);
  await host.prepareEnvironment(arenaLights(arenaId).studio);
  await giveWay();
  const builtAt = activeQuality();
  const arena = takeArena(arenaId, builtAt);
  await giveWay();
  const view = new MatchView({ ...request, arena, builtAt });
  await giveWay();
  await view.warm();
  return view;
}
