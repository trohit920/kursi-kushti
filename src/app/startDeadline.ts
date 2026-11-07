/**
 * Gives a match start a limit, so a stuck step ends in a plain message rather than a loading screen that
 * never leaves. The limit is on silence: a slow phone whose steps keep moving is left to finish, up to a
 * hard limit. A hidden tab is throttled, so its time does not count. Timers, clock and the last step's
 * time are handed in, so this stays pure.
 */

/** Longest a match start may go with no step finishing, in a visible tab, in ms. */
export const START_SILENCE_MS = 20_000;
/** Longest a match start may take in a visible tab, however busy it looks, in ms. */
export const START_HARD_LIMIT_MS = 60_000;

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
  now(): number;
  /** When a step of the start last finished, on the same clock as now. */
  lastProgressMs(): number;
}

/** Resolves or rejects with the work, or rejects when it goes silent or runs out of time. */
export function withStartDeadline<T>(work: Promise<T>, clock: DeadlineClock): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let timer = 0;
    let visibleMs = 0;
    let waitedFrom = clock.now();
    let quietFrom = clock.now();
    const silence = (): number => clock.now() - Math.max(clock.lastProgressMs(), quietFrom);
    const arm = (delayMs: number): void => {
      waitedFrom = clock.now();
      timer = clock.set(check, delayMs);
    };
    const check = (): void => {
      if (clock.isHidden()) {
        quietFrom = clock.now();
        arm(START_SILENCE_MS);
        return;
      }
      const quiet = silence();
      visibleMs += clock.now() - waitedFrom;
      if (quiet >= START_SILENCE_MS || visibleMs >= START_HARD_LIMIT_MS) {
        reject(new MatchStartTimeoutError());
        return;
      }
      arm(Math.min(START_SILENCE_MS - quiet, START_HARD_LIMIT_MS - visibleMs));
    };
    arm(START_SILENCE_MS);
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
