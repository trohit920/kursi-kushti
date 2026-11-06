/**
 * Everything of the game the title screen does not need, gathered behind one dynamic import: Three.js,
 * the views, the HUD and the renderer. The first paint never waits for any of it.
 */

import { getFighterDef } from '../core/data/fighters';
import {
  PortraitStage,
  STAGE_SAMPLE_FIGHTER,
  STAGE_STUDIO,
  stageIsWarm,
  warmStageOnce,
} from '../render/portrait';
import { startPrewarm } from '../render/prewarm';
import { type ContextWatcher, rendererHost, watchContext } from '../render/rendererHost';
import { giveWay } from '../render/warmScene';
import { prepareMatch } from './matchSession';

export type { ContextWatcher };
export { prepareMatch, stageIsWarm, startPrewarm, watchContext };

/** A menu stage on the page's renderer, once its reflection map and programs are ready. */
export async function createStage(): Promise<PortraitStage> {
  const host = rendererHost();
  await host.prepareEnvironment(STAGE_STUDIO);
  const stage = new PortraitStage(host);
  try {
    await warmStageOnce(stage, getFighterDef(STAGE_SAMPLE_FIGHTER), {
      pace: giveWay,
      drawInParts: true,
    });
  } catch (error) {
    stage.dispose();
    throw error;
  }
  return stage;
}

/** The page's renderer, for the dev-only hooks. */
export function pageRenderer(): ReturnType<typeof rendererHost>['renderer'] {
  return rendererHost().renderer;
}

/** Whether the browser has taken the graphics context away just now. */
export function contextIsLost(): boolean {
  return rendererHost().isLost();
}
