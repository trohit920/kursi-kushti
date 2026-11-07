/**
 * A cache with a limit in bytes, which lets go of what has gone longest unused. It keeps painted maps from
 * growing without end on a phone, where the tab is killed long before anything else complains.
 */

/** Keeps entries up to a size, in bytes. */
export class ByteBudgetCache<V> {
  private readonly limitBytes: number;
  private readonly entries = new Map<string, { value: V; size: number }>();
  private used = 0;

  constructor(limitBytes: number) {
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

  /** Stores an entry and lets go of the oldest until the rest fits; the newest always stays. */
  set(key: string, value: V, size: number): void {
    const known = this.entries.get(key);
    if (known !== undefined) {
      this.used -= known.size;
      this.entries.delete(key);
    }
    this.entries.set(key, { value, size });
    this.used += size;
    for (const [oldKey, oldEntry] of this.entries) {
      if (this.used <= this.limitBytes || oldKey === key) break;
      this.entries.delete(oldKey);
      this.used -= oldEntry.size;
    }
  }
}
