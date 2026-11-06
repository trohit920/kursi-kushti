/**
 * Decides whether a match is taking long enough to need a loading screen. Nothing shows for a quick
 * start, so a repeat match goes straight in. Timers are handed in, so this stays pure and testable.
 */

/** How long a start may take with nothing on screen, in ms. */
export const LOADING_DELAY_MS = 150;

/** The timer calls the gate uses; tests drive their own. */
export interface LoadingTimers {
  set(callback: () => void, delayMs: number): number;
  clear(handle: number): void;
}

/** Shows the screen when a start runs late and takes it down again. */
export class LoadingGate {
  private readonly timers: LoadingTimers;
  private readonly show: () => void;
  private readonly hide: () => void;
  private timer: number | null = null;
  private showing = false;

  constructor(timers: LoadingTimers, show: () => void, hide: () => void) {
    this.timers = timers;
    this.show = show;
    this.hide = hide;
  }

  /** A start has begun; starts the wait, once. */
  begin(): void {
    if (this.timer !== null || this.showing) return;
    this.timer = this.timers.set(() => {
      this.timer = null;
      this.showing = true;
      this.show();
    }, LOADING_DELAY_MS);
  }

  /** The start is over, one way or the other. */
  end(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    if (this.showing) this.hide();
    this.showing = false;
  }
}
