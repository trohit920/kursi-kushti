/**
 * Prepares the game in idle moments after the title appears, in small slices, so the first select screen
 * and first match find everything ready: maps painted, reflection maps filtered, programs linked and a
 * first arena built. It rehearses with real objects, so nothing has to be listed by hand, and a player
 * who hurries simply finds the remaining work done behind the loading screen.
 */

import { getFighterDef } from '../core/data/fighters';
import { ARENA_IDS, type ArenaId } from '../core/matchTypes';
import { arenaLights } from './arena';
import { idleHost } from './idleTurns';
import { prepareMatchView, prepareSurfaces } from './matchPreparation';
import { PortraitStage, STAGE_STUDIO, warmStageOnce } from './portrait';
import { type RendererHost, rendererHost } from './rendererHost';
import { runInSlices, type SliceStep } from './workSlices';

/** Longest idle slice, in ms. */
const SLICE_BUDGET_MS = 6;
/** The arena most players reach first. */
const FIRST_ARENA: ArenaId = 'rallyGround';
const SAMPLE_FIGHTERS = ['mody', 'rahool'] as const;

/** Gets the select and results stage's programs ready. */
async function rehearseStage(host: RendererHost): Promise<void> {
  await host.prepareEnvironment(STAGE_STUDIO);
  const stage = new PortraitStage(host);
  await warmStageOnce(stage, getFighterDef(SAMPLE_FIGHTERS[0]));
  stage.dispose();
}

/** Builds a whole match behind the scenes; the arena stays on the shelf for the real one. */
async function rehearseMatch(host: RendererHost, arenaId: ArenaId): Promise<void> {
  const view = await prepareMatchView({
    host,
    visuals: [getFighterDef(SAMPLE_FIGHTERS[0]).visual, getFighterDef(SAMPLE_FIGHTERS[1]).visual],
    arenaId,
    hasScreenKeys: true,
    isTouch: () => false,
    rules: null,
  });
  view.dispose();
}

/** The work, cheapest and most useful first. */
function prewarmSteps(): SliceStep[] {
  const host = rendererHost();
  const paints = ARENA_IDS.map((id) => () => prepareSurfaces(id));
  const environments = ARENA_IDS.map((id) => () => host.prepareEnvironment(arenaLights(id).studio));
  return [
    ...paints,
    () => rehearseStage(host),
    () => rehearseMatch(host, FIRST_ARENA),
    ...environments,
  ];
}

/** The running prewarm. */
export interface Prewarm {
  /** Stops before the next step and resolves once any step under way has finished. */
  stop(): Promise<void>;
}

/** Starts preparing in idle moments. */
export function startPrewarm(): Prewarm {
  let stopped = false;
  const running = runInSlices(
    [() => runInSlices(prewarmSteps(), idleHost, SLICE_BUDGET_MS, () => stopped)],
    idleHost,
    SLICE_BUDGET_MS,
    () => stopped,
  ).catch((error: unknown) => {
    console.warn('Preparing ahead stopped early; the first match will take longer.', error);
  });
  return {
    stop: () => {
      stopped = true;
      return running;
    },
  };
}
