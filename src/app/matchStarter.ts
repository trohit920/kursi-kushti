/**
 * Starts a match without a hitch: it gets everything ready first while the screen in front stays up,
 * with a loading screen only if that takes a while, and hands the game a session that can draw its first
 * real frame at once. If the
 * player has gone by then, or a newer start has begun, what was prepared is let go.
 */

import { reportStage } from '../bootReport';
import { lastStartProgressMs, noteStartProgress } from '../render/startProgress';
import type { Screen } from '../ui/router';
import { loadingScreen } from '../ui/screens/loading';
import type { MatchSetup } from './game';
import { loadRuntime } from './lazyRuntime';
import { LoadingGate } from './loadingGate';
import type { LiveSession, PreparedMatch } from './matchSession';
import { withStartDeadline } from './startDeadline';

/** Raised when the game asks for a session nobody has prepared. */
export class NoPreparedMatchError extends Error {
  constructor() {
    super('The match was started with nothing prepared.');
    this.name = 'NoPreparedMatchError';
  }
}

/** What the starter needs from the rest of the app. */
export interface MatchStarterHost {
  hudRoot: HTMLElement;
  onPause(): void;
  /** Pauses a match that has just begun, for a player who pressed Esc while it loaded. */
  pauseOnStart(): void;
  /** Called just before the work starts, so idle work can stop and share what it has done. */
  beforePrepare(): Promise<void>;
  /** The match is ready: start the game now. */
  begin(setup: MatchSetup): void;
  /** Getting the match ready failed. */
  failed(error: unknown): void;
  showOverlay(screen: Screen): void;
  hideOverlay(screen: Screen): void;
}

/** Runs one match start at a time. */
export class MatchStarter {
  private readonly host: MatchStarterHost;
  private readonly gate: LoadingGate;
  private latest = 0;
  private starting = false;
  private prepared: PreparedMatch | null = null;
  private overlay: Screen | null = null;
  private pauseWhenReady = false;

  constructor(host: MatchStarterHost) {
    this.host = host;
    this.gate = new LoadingGate(
      {
        now: () => performance.now(),
        set: (callback, delayMs) => window.setTimeout(callback, delayMs),
        clear: (handle) => window.clearTimeout(handle),
      },
      () => this.showLoading(),
      () => this.hideLoading(),
    );
  }

  /** Whether a start is under way. */
  isStarting(): boolean {
    return this.starting;
  }

  /** Gets a match ready and starts it; a newer start replaces this one. */
  start(setup: MatchSetup): void {
    this.starting = true;
    this.pauseWhenReady = false;
    this.latest += 1;
    const ticket = this.latest;
    this.gate.begin();
    noteStartProgress();
    withStartDeadline(this.prepare(setup, ticket), {
      set: (callback, delayMs) => window.setTimeout(callback, delayMs),
      clear: (handle) => window.clearTimeout(handle),
      isHidden: () => document.hidden,
      now: () => performance.now(),
      lastProgressMs: lastStartProgressMs,
    }).catch((error: unknown) => {
      if (ticket !== this.latest) return;
      this.cancel();
      this.host.failed(error);
    });
  }

  /** Turns the prepared match into the session the game runs. */
  takeSession(): LiveSession {
    const { prepared } = this;
    if (prepared === null) throw new NoPreparedMatchError();
    this.prepared = null;
    return prepared.open();
  }

  /** Forgets any start under way. */
  cancel(): void {
    this.starting = false;
    this.latest += 1;
    this.gate.cancel();
  }

  /** Does the slow part, then begins if this start is still the current one. */
  private async prepare(setup: MatchSetup, ticket: number): Promise<void> {
    const { host } = this;
    reportStage('match: stopping idle work');
    await host.beforePrepare();
    noteStartProgress();
    reportStage('match: loading the 3D half');
    const runtime = await loadRuntime();
    if (ticket !== this.latest) return;
    noteStartProgress();
    reportStage('match: preparing');
    const prepared = await runtime.prepareMatch(setup, host.hudRoot, host.onPause);
    if (ticket !== this.latest) {
      prepared.dispose();
      return;
    }
    await this.gate.finish();
    if (ticket !== this.latest) {
      prepared.dispose();
      return;
    }
    this.starting = false;
    this.prepared = prepared;
    reportStage('match running');
    host.begin(setup);
    if (this.pauseWhenReady) host.pauseOnStart();
    this.pauseWhenReady = false;
  }

  /** Shows the loading screen. */
  private showLoading(): void {
    this.overlay = loadingScreen(() => {
      this.pauseWhenReady = true;
    });
    this.host.showOverlay(this.overlay);
  }

  /** Takes the loading screen down. */
  private hideLoading(): void {
    if (this.overlay !== null) this.host.hideOverlay(this.overlay);
    this.overlay = null;
  }
}
