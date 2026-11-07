/**
 * What size the page really is, as pure rules. The visual viewport follows toolbars, so it wins where a
 * browser has one, except while zoomed or typing, when it describes only a part of the page. iOS can
 * report a rotation late or with the old size, so the size is read again some time after every event.
 */

/** A page size in CSS pixels. */
export interface ViewportSize {
  width: number;
  height: number;
}

/** What a browser reports at one moment. */
export interface ViewportReading {
  innerWidth: number;
  innerHeight: number;
  /** The visual viewport; null where the browser has none. */
  visual: { width: number; height: number; scale: number } | null;
  /** True while a text field has focus, when a keyboard may cover the lower part. */
  editing: boolean;
}

/** The size is read again this long after any event, in ms; iOS can report late. */
export const RECHECK_DELAYS_MS: readonly number[] = [100, 300, 700, 1500];

/** How far from 1 a scale may be and still count as not zoomed. */
const SCALE_SLACK = 0.01;

/** Whether a reading's visual viewport describes the whole page. */
function visualIsWholePage(reading: ViewportReading): boolean {
  const { visual, editing } = reading;
  if (visual === null || editing) return false;
  return Math.abs(visual.scale - 1) <= SCALE_SLACK && visual.width > 0 && visual.height > 0;
}

/** The page size a reading stands for, in whole CSS pixels. */
export function readViewport(reading: ViewportReading): ViewportSize {
  const source =
    visualIsWholePage(reading) && reading.visual !== null
      ? reading.visual
      : { width: reading.innerWidth, height: reading.innerHeight };
  return { width: Math.round(source.width), height: Math.round(source.height) };
}

/** Whether a page is taller than it is wide; a square counts as landscape. */
export function viewportOrientation(size: ViewportSize): 'portrait' | 'landscape' {
  return size.height > size.width ? 'portrait' : 'landscape';
}

/** Remembers the last good size and says when a reading changes it. */
export class ViewportTracker {
  private size: ViewportSize;

  constructor(first: ViewportReading) {
    this.size = readViewport(first);
  }

  /** The last good size. */
  current(): ViewportSize {
    return this.size;
  }

  /** Takes a reading; true when the size changed. */
  observe(reading: ViewportReading): boolean {
    const next = readViewport(reading);
    if (next.width <= 0 || next.height <= 0) return false;
    if (next.width === this.size.width && next.height === this.size.height) return false;
    if (reading.editing && next.width === this.size.width) return false;
    this.size = next;
    return true;
  }
}
