/**
 * What is being held down right now, pointers and game keys, as plain state. A button that appears under
 * a held finger or key must not take it for a new press, so screens ask this at the moment they arrive.
 */

/** Tracks pointers and keys between going down and coming up. */
export class HeldInputs {
  private readonly pointers = new Set<number>();
  private readonly keys = new Set<string>();

  /** Whether anything is down now. */
  anyHeld(): boolean {
    return this.pointers.size > 0 || this.keys.size > 0;
  }

  /** A pointer went down. */
  pointerDown(id: number): void {
    this.pointers.add(id);
  }

  /** A pointer came up or was cancelled. */
  pointerUp(id: number): void {
    this.pointers.delete(id);
  }

  /** A game key went down. */
  keyDown(code: string): void {
    this.keys.add(code);
  }

  /** A game key came up. */
  keyUp(code: string): void {
    this.keys.delete(code);
  }

  /** Forgets everything, for a page losing focus, when the ups will never come. */
  clear(): void {
    this.pointers.clear();
    this.keys.clear();
  }
}
