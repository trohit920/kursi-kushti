/**
 * Runs a list of jobs one at a time, each only when the pace allows, and gives up between jobs when told
 * to. A job may return a promise, which is waited out without holding the thread. The pace is handed
 * in, so this stays pure.
 */

/** One job. */
export type SliceStep = () => unknown;

/** Raised by a pace to abandon work under way; it is how a stopped rehearsal ends. */
export class WorkStoppedError extends Error {
  constructor() {
    super('The work was stopped.');
    this.name = 'WorkStoppedError';
  }
}

/** Runs the steps in order, waiting for the pace before each; a stop ends it quietly. */
export async function runPaced(
  steps: readonly SliceStep[],
  pace: () => Promise<void>,
  shouldStop: () => boolean,
): Promise<void> {
  try {
    for (const step of steps) {
      await pace();
      if (shouldStop()) return;
      await step();
    }
  } catch (error) {
    if (!(error instanceof WorkStoppedError)) throw error;
  }
}
