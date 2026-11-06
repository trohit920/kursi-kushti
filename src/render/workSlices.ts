/**
 * Runs a long list of small jobs in idle moments, so input never waits on them. Jobs run in order until
 * a turn's budget is spent, then give way until the next idle turn. A job may return a promise, which is
 * waited out without holding the thread. The clock and the idle turns are handed in, so this stays pure.
 */

/** One small job. */
export type SliceStep = () => unknown;

/** Where the time and the idle turns come from. */
export interface SliceHost {
  now(): number;
  /** Calls back in the next quiet moment. */
  nextTurn(callback: () => void): void;
}

/** Waits for the next idle turn. */
function turn(host: SliceHost): Promise<void> {
  return new Promise((resolve) => host.nextTurn(resolve));
}

/** Runs the steps in slices of about budgetMs; stops early, before a step, when shouldStop says so. */
export async function runInSlices(
  steps: readonly SliceStep[],
  host: SliceHost,
  budgetMs: number,
  shouldStop: () => boolean = () => false,
): Promise<void> {
  if (steps.length === 0) return;
  await turn(host);
  let sliceStart = host.now();
  for (const step of steps) {
    if (shouldStop()) return;
    if (host.now() - sliceStart >= budgetMs) {
      await turn(host);
      if (shouldStop()) return;
      sliceStart = host.now();
    }
    const outcome = step();
    if (outcome instanceof Promise) {
      await outcome;
      await turn(host);
      sliceStart = host.now();
    }
  }
}
