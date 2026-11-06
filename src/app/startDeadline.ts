/**
 * Gives a match start a limit, so a stuck step ends in a plain message rather than a loading screen that
 * never leaves. A hidden tab is throttled, so its time does not count until it comes back. The timer
 * and the page's state are handed in, so this stays pure.
 */

/** Longest a match may take to get ready in a visible tab, in ms. */
export const START_DEADLINE_MS = 20_000;

/** Raised when a match took too long to get ready. */
export class MatchStartTimeoutError extends Error {
  constructor() {
    super('The match took too long to get ready.');
    this.name = 'MatchStartTimeoutError';
  }
}

/** What the deadline needs from the page. */
export interface DeadlineClock {
  set(callback: () => void, delayMs: number): number;
  clear(handle: number): void;
  isHidden(): boolean;
}

/** Resolves or rejects with the work, or rejects when the deadline passes first. */
export function withStartDeadline<T>(work: Promise<T>, clock: DeadlineClock): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let timer = 0;
    const arm = (): void => {
      timer = clock.set(() => {
        if (clock.isHidden()) arm();
        else reject(new MatchStartTimeoutError());
      }, START_DEADLINE_MS);
    };
    arm();
    work.then(
      (value) => {
        clock.clear(timer);
        resolve(value);
      },
      (error: unknown) => {
        clock.clear(timer);
        reject(error);
      },
    );
  });
}
