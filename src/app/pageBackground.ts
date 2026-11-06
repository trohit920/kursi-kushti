/**
 * What goes on behind the menus: painting maps from the first paint, loading the 3D half, opening the
 * graphics and sound, and preparing, all only while the page is quiet (ruling R46). It also answers the
 * browser taking the graphics away. The flow only says when a match starts and asks what state it is in.
 */

import type { AudioManager } from '../audio/audioManager';
import { ARENA_IDS } from '../core/matchTypes';
import { afterFirstPaint, nextIdleTurn } from '../render/idleTurns';
import { PREWARM_QUIET_MS, watchInput, whenQuiet } from '../render/inputQuiet';
import { paintArenaMaps } from '../render/mapCache';
import { activeQuality } from '../render/qualitySetting';
import { ContextNotice } from '../ui/contextNotice';
import type { Router } from '../ui/router';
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

/** Runs the background work of one page. */
export class PageBackground {
  private readonly host: PageBackgroundHost;
  private readonly notice = new ContextNotice();
  private prewarm: { stop(): Promise<void> } | null = null;
  private matchStarted = false;

  constructor(host: PageBackgroundHost) {
    this.host = host;
    watchInput();
    host.audio.unlockOnFirstGesture(window, (open) => {
      void whenQuiet(PREWARM_QUIET_MS, () => false)
        .then(nextIdleTurn)
        .then(open);
    });
  }

  /** Starts it all, once the title has painted. */
  start(): void {
    this.run().catch((error: unknown) => {
      console.warn('Loading ahead failed; the first fight will try again.', error);
    });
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

  /** Paints from the first paint, as that costs the main thread nothing; the rest waits for quiet. */
  private async run(): Promise<void> {
    await afterFirstPaint();
    const { textureSize } = activeQuality();
    for (const arena of ARENA_IDS) void paintArenaMaps(arena, textureSize);
    if (!(await this.quietTurn())) return;
    const runtime = await loadRuntime();
    runtime.watchContext({
      lost: () => this.onContextLost(),
      restored: () => this.onContextRestored(),
    });
    if (!(await this.quietTurn())) return;
    try {
      runtime.pageRenderer();
    } catch (error) {
      this.host.failed(error);
      return;
    }
    if (!(await this.quietTurn())) return;
    this.host.audio.prepareAhead();
    if (!(await this.quietTurn())) return;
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
