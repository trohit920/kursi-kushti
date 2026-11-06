/**
 * Decides whether a match is taking long enough to need a loading screen. Nothing shows for a quick
 * start, so a repeat match goes straight in; a screen that does show stays long enough to read rather
 * than flashing. Timers and the clock are handed in, so this stays pure and testable.
 */

/** How long a start may take with nothing changing on screen, in ms. */
export const LOADING_DELAY_MS = 150;
/** The least time a loading screen stays up once shown, in ms. */
export const LOADING_MIN_SHOW_MS = 250;

/** The timer calls the gate uses; tests drive their own. */
export interface LoadingTimers {
  now(): number;
  set(callback: () => void, delayMs: number): number;
  clear(handle: number): void;
}

/** Shows the screen when a start runs late and takes it down again. */
export class LoadingGate {
  private readonly timers: LoadingTimers;
  private readonly show: () => void;
  private readonly hide: () => void;
  private timer: number | null = null;
  private shownAtMs: number | null = null;

  constructor(timers: LoadingTimers, show: () => void, hide: () => void) {
    this.timers = timers;
    this.show = show;
    this.hide = hide;
  }

  /** A start has begun; starts the wait, once. */
  begin(): void {
    if (this.timer !== null || this.shownAtMs !== null) return;
    this.timer = this.timers.set(() => {
      this.timer = null;
      this.shownAtMs = this.timers.now();
      this.show();
    }, LOADING_DELAY_MS);
  }

  /** The start is ready: resolves once any screen has been up long enough and is down. */
  async finish(): Promise<void> {
    this.clearTimer();
    if (this.shownAtMs === null) return;
    const leftMs = this.shownAtMs + LOADING_MIN_SHOW_MS - this.timers.now();
    if (leftMs > 0) {
      await new Promise<void>((resolve) => {
        this.timer = this.timers.set(() => {
          this.timer = null;
          resolve();
        }, leftMs);
      });
    }
    this.cancel();
  }

  /** The start is off: everything goes at once. */
  cancel(): void {
    this.clearTimer();
    if (this.shownAtMs !== null) this.hide();
    this.shownAtMs = null;
  }

  /** Stops any timer waiting. */
  private clearTimer(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
  }
}
