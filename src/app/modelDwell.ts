/**
 * When to fetch a fighter's 3D model while the player browses the roster. A model is asked for only
 * after the cursor has rested on its fighter for a moment, and only once, so running the cursor across
 * the strip downloads nothing and fighters never looked at are never fetched.
 */

/** How long the cursor rests on a fighter before its model is asked for, in ms. */
export const MODEL_DWELL_MS = 300;

/** Starts and stops one-shot timers; the browser's in the game, a hand-moved one in tests. */
export interface DwellClock {
  set(run: () => void, ms: number): number;
  clear(handle: number): void;
}

/** What a dwell needs from the game. */
export interface DwellOptions {
  /** Whether a fighter has a model at all; built figures and player-made fighters do not. */
  hasModel(fighterId: string): boolean;
  /** Asks for a fighter's model. */
  request(fighterId: string): void;
  clock: DwellClock;
  /** Rest before asking, in ms; MODEL_DWELL_MS unless a test says otherwise. */
  dwellMs?: number;
}

/** The browser's timers as a dwell clock. */
export const WINDOW_CLOCK: DwellClock = {
  set: (run, ms) => window.setTimeout(run, ms),
  clear: (handle) => window.clearTimeout(handle),
};

/** Asks for the model of the fighter the cursor rests on, once per fighter. */
export class ModelDwell {
  private readonly options: DwellOptions;
  private readonly dwellMs: number;
  private readonly asked = new Set<string>();
  private timer: number | null = null;

  constructor(options: DwellOptions) {
    this.options = options;
    this.dwellMs = options.dwellMs ?? MODEL_DWELL_MS;
  }

  /** The cursor is now on this fighter, or on no fighter. */
  point(fighterId: string | null): void {
    this.cancel();
    if (fighterId === null || this.asked.has(fighterId)) return;
    if (!this.options.hasModel(fighterId)) return;
    this.timer = this.options.clock.set(() => {
      this.timer = null;
      this.asked.add(fighterId);
      this.options.request(fighterId);
    }, this.dwellMs);
  }

  /** Drops a wait under way, as when the screen goes. */
  cancel(): void {
    if (this.timer === null) return;
    this.options.clock.clear(this.timer);
    this.timer = null;
  }
}
