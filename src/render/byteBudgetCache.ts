/**
 * A cache with a limit in bytes, which lets go of what has gone longest unused. It keeps painted maps from
 * growing without end on a phone, where the tab is killed long before anything else complains. A key can
 * be held while a match is being built, so what the build is about to read cannot be let go first.
 */

/** Keeps entries up to a size, in bytes. */
export class ByteBudgetCache<V> {
  private readonly limitBytes: () => number;
  private readonly entries = new Map<string, { value: V; size: number }>();
  private readonly holds = new Map<string, number>();
  private used = 0;

  constructor(limitBytes: () => number) {
    this.limitBytes = limitBytes;
  }

  /** Bytes held now. */
  bytes(): number {
    return this.used;
  }

  /** An entry, which now counts as just used. */
  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (entry === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  /** Stores an entry and lets go of the oldest unheld ones until the rest fits; the newest stays. */
  set(key: string, value: V, size: number): void {
    const known = this.entries.get(key);
    if (known !== undefined) {
      this.used -= known.size;
      this.entries.delete(key);
    }
    this.entries.set(key, { value, size });
    this.used += size;
    const limit = this.limitBytes();
    for (const [oldKey, oldEntry] of this.entries) {
      if (this.used <= limit) break;
      if (oldKey === key || this.holds.has(oldKey)) continue;
      this.entries.delete(oldKey);
      this.used -= oldEntry.size;
    }
  }

  /** Keeps a key, present or still to come, until it is released as often as it was held. */
  hold(key: string): void {
    this.holds.set(key, (this.holds.get(key) ?? 0) + 1);
  }

  /** Lets a held key go back to being fair game. */
  release(key: string): void {
    const count = this.holds.get(key) ?? 0;
    if (count <= 1) this.holds.delete(key);
    else this.holds.set(key, count - 1);
  }
}
