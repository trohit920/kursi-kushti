/**
 * A tiny timer list driven by the time the game gives it instead of by the wall clock. The HUD uses
 * it to expire callouts, so a paused game, which gives it no time, holds every callout where it is.
 */

interface Entry {
  id: number;
  remainingMs: number;
  run: () => void;
}

/** Timers that only move when told how much time has passed. */
export class CalloutClock {
  private entries: Entry[] = [];
  private nextId = 1;

  /** Runs a callback after the given game time; returns an id for cancel. */
  schedule(delayMs: number, run: () => void): number {
    const id = this.nextId++;
    this.entries.push({ id, remainingMs: delayMs, run });
    return id;
  }

  /** Forgets one timer; an unknown id is ignored. */
  cancel(id: number): void {
    this.entries = this.entries.filter((entry) => entry.id !== id);
  }

  /** Forgets every timer. */
  clear(): void {
    this.entries = [];
  }

  /** How many timers are waiting. */
  pending(): number {
    return this.entries.length;
  }

  /** Moves time on and runs what came due, in the order it was scheduled; bad time counts as none. */
  advance(elapsedMs: number): void {
    if (!(elapsedMs > 0) || !Number.isFinite(elapsedMs)) return;
    const waiting = this.entries;
    const due: Entry[] = [];
    this.entries = [];
    for (const entry of waiting) {
      const remainingMs = entry.remainingMs - elapsedMs;
      if (remainingMs <= 0) due.push(entry);
      else this.entries.push({ ...entry, remainingMs });
    }
    for (const entry of due) entry.run();
  }
}
