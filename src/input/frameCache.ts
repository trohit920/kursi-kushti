/**
 * Shares one read of something expensive between everything that asks in the same animation frame.
 * The frame is identified by a time the host supplies; invalidate forces the next get to read again,
 * for the moments the source is known to have changed inside a frame.
 */

/** Caches the value of a read for as long as the frame time stays the same. */
export class FrameCache<T> {
  private readonly read: () => T;
  private readonly frameTime: () => number | null;
  private cachedFrame: number | null = null;
  private value: T | null = null;
  private fresh = false;

  constructor(read: () => T, frameTime: () => number | null) {
    this.read = read;
    this.frameTime = frameTime;
  }

  /** The value for this frame, read once; read every time when the frame time is unknown. */
  get(): T {
    const frame = this.frameTime();
    if (this.fresh && frame !== null && frame === this.cachedFrame && this.value !== null) {
      return this.value;
    }
    this.value = this.read();
    this.cachedFrame = frame;
    this.fresh = true;
    return this.value;
  }

  /** Forgets the cached value so the next get reads again. */
  invalidate(): void {
    this.fresh = false;
  }
}
