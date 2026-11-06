/**
 * Knows how long the player has left the page alone. Any preparation that would hold the main thread
 * waits for quiet here, so it never lands under a player who is moving through the menus.
 */

/** Ruling R46: work that could be felt waits for this long with no input, in ms. */
export const PREWARM_QUIET_MS = 2000;
/** How often a wait looks again, in ms. */
const QUIET_POLL_MS = 100;
const INPUT_EVENTS = ['keydown', 'pointerdown', 'touchstart', 'wheel'] as const;

/** Time since the last input; the clock is handed in, so this stays pure. */
export class InputQuiet {
  private readonly now: () => number;
  private lastInputMs: number;

  constructor(now: () => number) {
    this.now = now;
    this.lastInputMs = now();
  }

  /** Marks an input now. */
  noteInput(): void {
    this.lastInputMs = this.now();
  }

  /** Whether nothing has happened for a time, in ms. */
  quietFor(quietMs: number): boolean {
    return this.now() - this.lastInputMs >= quietMs;
  }
}

let page: InputQuiet | null = null;

/** The page's watcher; made the first time, which starts the clock. */
function pageQuiet(): InputQuiet {
  if (page !== null) return page;
  const made = new InputQuiet(() => performance.now());
  for (const name of INPUT_EVENTS) {
    window.addEventListener(name, () => made.noteInput(), { capture: true, passive: true });
  }
  page = made;
  return made;
}

/** Starts watching for input now, so even the first quiet wait knows of a press before it. */
export function watchInput(): void {
  pageQuiet();
}

/** Resolves once the player has left the page alone for a time, or as soon as stopped says so. */
export async function whenQuiet(quietMs: number, stopped: () => boolean): Promise<void> {
  const watcher = pageQuiet();
  while (!stopped() && !watcher.quietFor(quietMs)) {
    await new Promise((resolve) => setTimeout(resolve, QUIET_POLL_MS));
  }
}
