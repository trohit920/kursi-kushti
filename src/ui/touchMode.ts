/**
 * Tells the page whether it is being used by touch. A coarse main pointer or the first touch seen
 * switches the body to the "touch-ui" class, which CSS uses to swap the D-pad for the joystick, and
 * anything that lays out around the controls can listen for the change.
 */

import { isTouchEnvironment } from '../input/touch';

const COARSE_QUERY = '(pointer: coarse)';
const TOUCH_POINTER = 'touch';
const TOUCH_CLASS = 'touch-ui';

/** Watches the pointer kind and keeps the body class in step. */
export class TouchMode {
  private readonly listeners = new Set<() => void>();
  private coarse: boolean;
  private touchSeen = false;
  private readonly query: MediaQueryList | null;

  constructor() {
    this.query = typeof window.matchMedia === 'function' ? window.matchMedia(COARSE_QUERY) : null;
    this.coarse = this.query?.matches ?? false;
    this.query?.addEventListener('change', this.onQueryChange);
    window.addEventListener('pointerdown', this.onPointerDown, { capture: true, passive: true });
    this.apply();
  }

  /** True when the page should show touch controls. */
  isTouch(): boolean {
    return isTouchEnvironment(this.coarse, this.touchSeen);
  }

  /** Calls back whenever touch mode turns on or off; returns the way to stop listening. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private readonly onQueryChange = (event: MediaQueryListEvent): void => {
    this.update(event.matches, this.touchSeen);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === TOUCH_POINTER && !this.touchSeen) this.update(this.coarse, true);
  };

  /** Stores new facts and tells listeners when the answer changed. */
  private update(coarse: boolean, touchSeen: boolean): void {
    const before = this.isTouch();
    this.coarse = coarse;
    this.touchSeen = touchSeen;
    this.apply();
    if (before !== this.isTouch()) for (const listener of [...this.listeners]) listener();
  }

  /** Puts the touch class on the body to match. */
  private apply(): void {
    document.body.classList.toggle(TOUCH_CLASS, this.isTouch());
  }
}

let shared: TouchMode | null = null;

/** The page's one TouchMode, made on first use. */
export function touchMode(): TouchMode {
  shared ??= new TouchMode();
  return shared;
}
