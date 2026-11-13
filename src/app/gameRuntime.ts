/**
 * Everything of the game the title screen does not need, gathered behind one dynamic import: Three.js,
 * the views, the HUD and the renderer. The first paint never waits for any of it.
 */

import { getFighterDef } from '../core/data/fighters';
import { pendingAvatar, requestAvatars } from '../render/avatarLoader';
import { nextIdleTurn } from '../render/idleTurns';
import { paintWeave } from '../render/mapCache';
import {
  PortraitStage,
  STAGE_SAMPLE_FIGHTER,
  STAGE_STUDIO,
  warmStageOnce,
} from '../render/portrait';
import { startPrewarm } from '../render/prewarm';
import { type ContextWatcher, rendererHost, watchContext } from '../render/rendererHost';
import { prepareMatch } from './matchSession';

export type { ContextWatcher };
export { pendingAvatar, prepareMatch, requestAvatars, startPrewarm, watchContext };

/** A menu stage on the page's renderer, once its map, reflections and programs are ready. */
export async function createStage(): Promise<PortraitStage> {
  const host = rendererHost();
  await paintWeave();
  await host.prepareEnvironment(STAGE_STUDIO);
  await nextIdleTurn();
  const stage = new PortraitStage(host);
  try {
    await warmStageOnce(stage, getFighterDef(STAGE_SAMPLE_FIGHTER), {
      pace: nextIdleTurn,
      drawInParts: true,
    });
  } catch (error) {
    stage.dispose();
    throw error;
  }
  return stage;
}

/** Prepares what a menu stage needs, in idle turns, for the screen that will soon want one. */
export async function warmStage(): Promise<void> {
  const stage = await createStage();
  stage.dispose();
}

/** The page's renderer, which opens the graphics the first time. */
export function pageRenderer(): ReturnType<typeof rendererHost>['renderer'] {
  return rendererHost().renderer;
}

/** Whether the browser has taken the graphics context away just now. */
export function contextIsLost(): boolean {
  return rendererHost().isLost();
}
