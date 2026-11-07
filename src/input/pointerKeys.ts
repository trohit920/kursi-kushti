/**
 * Which pointer holds which key, for one set of on-screen controls. Each player's controls keep their
 * own, so a finger on one player's buttons can only ever act for that player, and a key stays down until
 * the last finger on it has come up.
 */

/** Tracks the fingers on one cluster of keys. */
export class PointerKeys {
  private readonly codes = new Map<number, string>();

  /** A pointer goes down on a key; true when the key should go down now. */
  press(pointerId: number, code: string): boolean {
    if (this.codes.has(pointerId)) return false;
    this.codes.set(pointerId, code);
    return this.countFor(code) === 1;
  }

  /** A pointer comes up; the key that should come up now, or null. */
  release(pointerId: number): string | null {
    const code = this.codes.get(pointerId);
    if (code === undefined) return null;
    this.codes.delete(pointerId);
    return this.countFor(code) === 0 ? code : null;
  }

  /** Every pointer holding a key now. */
  pointerIds(): number[] {
    return [...this.codes.keys()];
  }

  /** Number of pointers holding a code. */
  private countFor(code: string): number {
    let count = 0;
    for (const held of this.codes.values()) if (held === code) count += 1;
    return count;
  }
}
