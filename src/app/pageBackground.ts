/**
 * What goes on behind the menus. The 3D half and the menu stage start when the player leaves the title,
 * sliced on idle turns, or sooner if the title sits quiet (ruling R47). Maps, rehearsal and arena builds
 * run only while the page is quiet (ruling R46). It also answers the browser taking the graphics away.
 * The flow only says what the player did and what state the game is in.
 */

import type { AudioManager } from '../audio/audioManager';
import { reportFailure, reportStage } from '../bootReport';
import { ARENA_IDS } from '../core/matchTypes';
import { afterFirstPaint, nextIdleTurn } from '../render/idleTurns';
import { PREWARM_QUIET_MS, watchInput, whenQuiet } from '../render/inputQuiet';
import { paintArenaMaps } from '../render/mapCache';
import { activeQuality } from '../render/qualitySetting';
import { ContextNotice } from '../ui/contextNotice';
import type { Router } from '../ui/router';
import { plainCause } from './failure';
import { loadRuntime } from './lazyRuntime';

/** What this needs from the rest of the app. */
export interface PageBackgroundHost {
  audio: AudioManager;
  router: Router;
  matchRunning(): boolean;
  /** Pauses a running match, showing its pause menu. */
  pauseMatch(): void;
  /** The graphics cannot run at all. */
  failed(error: unknown): void;
}

/** Background work failed: the game may go on, but the failure must be seen, not left in a console. */
function reportBackgroundFailure(error: unknown): void {
  reportFailure('background', error, `Loading ahead failed: ${plainCause(error)}.`);
}

/** Runs the background work of one page. */
export class PageBackground {
  private readonly host: PageBackgroundHost;
  private readonly notice = new ContextNotice();
  private prewarm: { stop(): Promise<void> } | null = null;
  private matchStarted = false;
  private stagePreparing: Promise<void> | null = null;

  constructor(host: PageBackgroundHost) {
    this.host = host;
    watchInput();
    host.audio.unlockOnFirstGesture(window, (build) => {
      void nextIdleTurn().then(build);
    });
  }

  /** Starts it all, once the title has painted. */
  start(): void {
    this.run().catch(reportBackgroundFailure);
  }

  /** A match is about to be prepared: nothing starts after this, and what is running stops. */
  matchStarting(): Promise<void> {
    this.matchStarted = true;
    return this.prewarm?.stop() ?? Promise.resolve();
  }

  /** Waits for a quiet page; true once it is time to go on, false if a match has started instead. */
  private async quietTurn(): Promise<boolean> {
    await whenQuiet(PREWARM_QUIET_MS, () => this.matchStarted);
    if (this.matchStarted) return false;
    await nextIdleTurn();
    return !this.matchStarted;
  }

  /** The player has left the title: the select stage is coming, so its preparation starts now. */
  playerLeftTitle(): void {
    this.prepareStage().catch(reportBackgroundFailure);
  }

  /** Loads the 3D half, opens the graphics and warms the stage, once, a step per idle turn. */
  private prepareStage(): Promise<void> {
    this.stagePreparing ??= this.runStagePreparation().catch((error: unknown) => {
      this.stagePreparing = null;
      throw error;
    });
    return this.stagePreparing;
  }

  /** The steps of preparing the stage; no WebGL means saying so now. */
  private async runStagePreparation(): Promise<void> {
    reportStage('loading the 3D half');
    const runtime = await loadRuntime();
    reportStage('opening the graphics');
    runtime.watchContext({
      lost: () => this.onContextLost(),
      restored: () => this.onContextRestored(),
    });
    await nextIdleTurn();
    try {
      runtime.pageRenderer();
    } catch (error) {
      this.host.failed(error);
      return;
    }
    await nextIdleTurn();
    reportStage('warming the menu stage');
    await runtime.warmStage();
    reportStage('menu stage ready');
  }

  /** On a quiet page: the stage, then maps, then the rehearsal. */
  private async run(): Promise<void> {
    await afterFirstPaint();
    if (!(await this.quietTurn())) return;
    await this.prepareStage();
    if (!(await this.quietTurn())) return;
    const { textureSize } = activeQuality();
    for (const arena of ARENA_IDS) void paintArenaMaps(arena, textureSize);
    if (!(await this.quietTurn())) return;
    const runtime = await loadRuntime();
    this.prewarm = runtime.startPrewarm();
  }

  /** The browser took the graphics: pause any match and say so plainly; a menu carries on. */
  private onContextLost(): void {
    const inMatch = this.host.matchRunning();
    if (inMatch) {
      this.host.router.setInputEnabled(false);
      this.host.pauseMatch();
    }
    this.notice.show(inMatch);
  }

  /** The graphics are back and the views have recovered; a paused match waits on its menu. */
  private onContextRestored(): void {
    this.host.router.setInputEnabled(true);
    this.notice.hide();
  }
}
