/**
 * The browser side of the viewport rules. It listens to every event that can mean a new size, reads the
 * size again after each one and once a second, puts the answer in CSS variables for the layout, and tells
 * whoever draws. Everything that needs the page's size asks here, so nothing can hold a stale one.
 */

import type { SafeInsets } from './cameraFraming';
import {
  RECHECK_DELAYS_MS,
  type ViewportReading,
  type ViewportSize,
  ViewportTracker,
} from './viewportModel';

const WIDTH_VARIABLE = '--app-width';
const HEIGHT_VARIABLE = '--app-height';
/** A last resort for a change no event reported, in ms. */
const HEARTBEAT_MS = 1000;
const EDITABLE_TAGS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA']);
const INSET_PROBE_CSS =
  'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';

/** Reads what the browser says now. */
function readBrowser(): ViewportReading {
  const visual = window.visualViewport ?? null;
  return {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    visual:
      visual === null ? null : { width: visual.width, height: visual.height, scale: visual.scale },
    editing: EDITABLE_TAGS.has(document.activeElement?.tagName ?? ''),
  };
}

/** One hidden element whose padding is the safe area, the only way a page can read it. */
let insetProbe: HTMLElement | null = null;

/** What notches and home bars take from each edge now, in pixels; nothing where they cannot be read. */
export function safeAreaInsets(): SafeInsets {
  if (insetProbe === null) {
    insetProbe = document.createElement('div');
    insetProbe.style.cssText = INSET_PROBE_CSS;
    insetProbe.setAttribute('aria-hidden', 'true');
    document.body.append(insetProbe);
  }
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(insetProbe);
  return {
    top: Number.parseFloat(paddingTop) || 0,
    right: Number.parseFloat(paddingRight) || 0,
    bottom: Number.parseFloat(paddingBottom) || 0,
    left: Number.parseFloat(paddingLeft) || 0,
  };
}

/** Keeps one page's size true. */
class ViewportWatch {
  private readonly tracker = new ViewportTracker(readBrowser());
  private readonly listeners = new Set<() => void>();
  private rechecks: number[] = [];

  constructor() {
    this.writeVariables();
    const onEvent = (): void => this.onEvent();
    for (const name of ['resize', 'orientationchange', 'pageshow', 'focus']) {
      window.addEventListener(name, onEvent);
    }
    window.visualViewport?.addEventListener('resize', onEvent);
    screen.orientation?.addEventListener?.('change', onEvent);
    document.addEventListener('visibilitychange', onEvent);
    document.addEventListener('focusout', onEvent);
    window.setInterval(() => {
      if (!document.hidden) this.check();
    }, HEARTBEAT_MS);
  }

  /** The size now. */
  size(): ViewportSize {
    this.check();
    return this.tracker.current();
  }

  /** Adds a listener for a change of size; the result removes it. */
  listen(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Something happened: read now, and again a few times, since iOS can report late. */
  private onEvent(): void {
    this.check();
    for (const handle of this.rechecks) window.clearTimeout(handle);
    this.rechecks = RECHECK_DELAYS_MS.map((delayMs) =>
      window.setTimeout(() => this.check(), delayMs),
    );
  }

  /** Reads the size and passes on any change; a page left scrolled by a keyboard goes back. */
  private check(): void {
    const reading = readBrowser();
    if (!reading.editing && window.scrollY !== 0) window.scrollTo(0, 0);
    if (!this.tracker.observe(reading)) return;
    this.writeVariables();
    for (const listener of [...this.listeners]) listener();
  }

  /** Gives the layout the size. */
  private writeVariables(): void {
    const { width, height } = this.tracker.current();
    const { style } = document.documentElement;
    style.setProperty(WIDTH_VARIABLE, `${width}px`);
    style.setProperty(HEIGHT_VARIABLE, `${height}px`);
  }
}

let watch: ViewportWatch | null = null;

/** The page's one watch, started on first use. */
function viewportWatch(): ViewportWatch {
  watch ??= new ViewportWatch();
  return watch;
}

/** Starts watching, so the layout has its size before anything is drawn. */
export function startViewportWatch(): void {
  viewportWatch();
}

/** The page's true size now, in CSS pixels. */
export function liveViewport(): ViewportSize {
  return viewportWatch().size();
}

/** Calls back when the page's size changes; the result stops it. */
export function onViewportChange(listener: () => void): () => void {
  return viewportWatch().listen(listener);
}
