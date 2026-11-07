/**
 * Decides when the render tier should move, from frame times alone. It looks at a short rolling window
 * and steps down quickly when most of it is slow; it steps up only after many seconds with hardly a
 * slow frame, and each failed try doubles the wait before the next. That hysteresis is what stops it
 * hunting between two tiers. Pure, with no clock or browser, and it allocates nothing per frame.
 */

import { QUALITY_TIER_ORDER, type QualityTier } from './quality';

/** A frame this long or longer counts as slow, in ms: under about 45 frames a second. */
const SLOW_FRAME_MS = 22;
/** Frames in the rolling window. */
const WINDOW_FRAMES = 30;
/** Slow frames in a full window that step the tier down. */
const SLOW_TO_STEP_DOWN = 18;
/** More slow frames than this in the window and the tier does not count as comfortably fast. */
const SLOW_ALLOWED_TO_STEP_UP = 2;
/** How long a tier must run comfortably before the first try at the next one up, in ms. */
const FIRST_STEP_UP_WAIT_MS = 12_000;
/** The longest wait between tries, in ms. */
const MAX_STEP_UP_WAIT_MS = 480_000;
/** A step down this soon after a step up means that step up failed, in ms. */
const FAILED_STEP_UP_MS = 15_000;
const BACKOFF_FACTOR = 2;
/** This long in nothing but slow frames steps down however few they are, in ms. */
const SUSTAINED_SLOW_MS = 2500;
/** A frame this long says nothing about the tier, in ms: a stall, or a throttled background tab. */
const NOT_EVIDENCE_MS = 1000;

/** Watches frame times and says when to change tier. */
export class QualityGovernor {
  private current: QualityTier;
  /** The best tier this device may reach. */
  private readonly ceiling: QualityTier;
  private readonly slowFlags = new Uint8Array(WINDOW_FRAMES);
  private cursor = 0;
  private filled = 0;
  private slowCount = 0;
  private comfortableMs = 0;
  private slowRunMs = 0;
  private stepUpWaitMs = FIRST_STEP_UP_WAIT_MS;
  /** Time since the last step up, in ms, or null once that step has stood long enough to trust. */
  private sinceStepUpMs: number | null = null;

  constructor(start: QualityTier, ceiling: QualityTier = 'high') {
    this.current = start;
    this.ceiling = ceiling;
  }

  /** The tier it wants now. */
  tier(): QualityTier {
    return this.current;
  }

  /** Takes one frame's time, in ms, and returns the new tier when it changes; zero is ignored. */
  observe(frameMs: number): QualityTier | null {
    if (!(frameMs > 0)) return null;
    if (frameMs >= NOT_EVIDENCE_MS) {
      this.slowRunMs = 0;
      return null;
    }
    const slow = frameMs >= SLOW_FRAME_MS;
    this.record(slow);
    this.ageStepUp(frameMs);
    this.slowRunMs = slow ? this.slowRunMs + frameMs : 0;
    const windowSlow = this.filled === WINDOW_FRAMES && this.slowCount >= SLOW_TO_STEP_DOWN;
    if (windowSlow || this.slowRunMs >= SUSTAINED_SLOW_MS) return this.stepDown();
    this.comfortableMs =
      this.slowCount > SLOW_ALLOWED_TO_STEP_UP ? 0 : this.comfortableMs + frameMs;
    return this.comfortableMs >= this.stepUpWaitMs ? this.stepUp() : null;
  }

  /** Forgets recent frames, for a page coming back into view, whose last frames were throttled. */
  forgetRecent(): void {
    this.clearWindow();
  }

  /** Puts one frame in the rolling window. */
  private record(slow: boolean): void {
    const flag = slow ? 1 : 0;
    if (this.filled === WINDOW_FRAMES) this.slowCount -= this.slowFlags[this.cursor] ?? 0;
    else this.filled += 1;
    this.slowFlags[this.cursor] = flag;
    this.slowCount += flag;
    this.cursor = (this.cursor + 1) % WINDOW_FRAMES;
  }

  /** Forgets a step up that has stood for long enough. */
  private ageStepUp(frameMs: number): void {
    if (this.sinceStepUpMs === null) return;
    this.sinceStepUpMs += frameMs;
    if (this.sinceStepUpMs < FAILED_STEP_UP_MS) return;
    this.sinceStepUpMs = null;
    this.stepUpWaitMs = FIRST_STEP_UP_WAIT_MS;
  }

  /** Moves down a tier, if there is one, and lengthens the wait if a step up has just failed. */
  private stepDown(): QualityTier | null {
    if (this.sinceStepUpMs !== null) {
      this.stepUpWaitMs = Math.min(this.stepUpWaitMs * BACKOFF_FACTOR, MAX_STEP_UP_WAIT_MS);
      this.sinceStepUpMs = null;
    }
    this.clearWindow();
    const next = QUALITY_TIER_ORDER[QUALITY_TIER_ORDER.indexOf(this.current) + 1];
    if (next === undefined) return null;
    this.current = next;
    return next;
  }

  /** Moves up a tier, if there is one under the ceiling. */
  private stepUp(): QualityTier | null {
    this.comfortableMs = 0;
    if (this.current === this.ceiling) return null;
    const next = QUALITY_TIER_ORDER[QUALITY_TIER_ORDER.indexOf(this.current) - 1];
    if (next === undefined) return null;
    this.clearWindow();
    this.current = next;
    this.sinceStepUpMs = 0;
    return next;
  }

  /** Starts judging afresh, as frames from before a change say nothing about the new tier. */
  private clearWindow(): void {
    this.slowFlags.fill(0);
    this.cursor = 0;
    this.filled = 0;
    this.slowCount = 0;
    this.comfortableMs = 0;
    this.slowRunMs = 0;
  }
}
