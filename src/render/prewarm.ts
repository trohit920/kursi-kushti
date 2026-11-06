/**
 * Prepares the game while the player leaves the page alone, so the first select screen and first match
 * find everything ready: reflection maps filtered, programs linked and a first arena built. Ruling R46:
 * anything that could be felt runs only after two seconds with no input, and the next input stops it
 * between steps until the page is quiet again. It rehearses with real objects, so nothing has to be
 * listed by hand; a player who hurries finds the remaining work done behind the loading screen.
 */

import { getFighterDef } from '../core/data/fighters';
import { ARENA_IDS, type ArenaId } from '../core/matchTypes';
import { arenaLights } from './arena';
import { nextIdleTurn } from './idleTurns';
import { PREWARM_QUIET_MS, whenQuiet } from './inputQuiet';
import { prepareMatchView } from './matchPreparation';
import { PortraitStage, STAGE_STUDIO, warmStageOnce } from './portrait';
import { type RendererHost, rendererHost } from './rendererHost';
import type { WarmPacing } from './warmScene';
import { runPaced, type SliceStep, WorkStoppedError } from './workSlices';

/** How long a stop waits for a step under way, in ms; a match must not wait on idle work for long. */
const STOP_WAIT_MS = 1000;
/** The arena most players reach first. */
const FIRST_ARENA: ArenaId = 'rallyGround';
const SAMPLE_FIGHTERS = ['mody', 'rahool'] as const;

/** Gets the select and results stage's programs ready. */
async function rehearseStage(host: RendererHost, pacing: WarmPacing): Promise<void> {
  await host.prepareEnvironment(STAGE_STUDIO);
  await pacing.pace();
  const stage = new PortraitStage(host);
  try {
    await warmStageOnce(stage, getFighterDef(SAMPLE_FIGHTERS[0]), pacing);
  } finally {
    stage.dispose();
  }
}

/** Builds a whole match behind the scenes; the arena stays on the shelf for the real one. */
async function rehearseMatch(
  host: RendererHost,
  arenaId: ArenaId,
  pacing: WarmPacing,
): Promise<void> {
  const view = await prepareMatchView(
    {
      host,
      visuals: [getFighterDef(SAMPLE_FIGHTERS[0]).visual, getFighterDef(SAMPLE_FIGHTERS[1]).visual],
      arenaId,
      hasScreenKeys: true,
      isTouch: () => false,
      rules: null,
    },
    pacing,
  );
  view.dispose();
}

/** The work, most useful first. */
function prewarmSteps(pacing: WarmPacing): SliceStep[] {
  const host = rendererHost();
  const environments = ARENA_IDS.map((id) => () => host.prepareEnvironment(arenaLights(id).studio));
  return [
    () => rehearseStage(host, pacing),
    () => rehearseMatch(host, FIRST_ARENA, pacing),
    ...environments,
  ];
}

/** The running prewarm. */
export interface Prewarm {
  /** Stops before the next piece of work; resolves when it has, or after a short wait regardless. */
  stop(): Promise<void>;
}

/** Starts preparing whenever the page is quiet. */
export function startPrewarm(): Prewarm {
  let stopped = false;
  const pace = async (): Promise<void> => {
    await whenQuiet(PREWARM_QUIET_MS, () => stopped);
    if (stopped) throw new WorkStoppedError();
    await nextIdleTurn();
    await whenQuiet(PREWARM_QUIET_MS, () => stopped);
    if (stopped) throw new WorkStoppedError();
  };
  const running = runPaced(prewarmSteps({ pace, drawInParts: true }), pace, () => stopped).catch(
    (error: unknown) => {
      console.warn('Preparing ahead stopped early; the first match will take longer.', error);
    },
  );
  return {
    stop: () => {
      stopped = true;
      return Promise.race([
        running,
        new Promise<void>((resolve) => setTimeout(resolve, STOP_WAIT_MS)),
      ]);
    },
  };
}
