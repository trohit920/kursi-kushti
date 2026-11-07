/**
 * Tells the page whether it is being used by touch. A coarse main pointer or the first touch seen
 * switches the body to the "touch-ui" class, which CSS uses to swap the D-pad for the joystick, and
 * anything that lays out around the controls can listen for the change.
 */

import { type PointerKind, TouchState } from '../input/touch';

const COARSE_QUERY = '(pointer: coarse)';
const TOUCH_CLASS = 'touch-ui';
const POINTER_KINDS: ReadonlySet<string> = new Set(['mouse', 'touch', 'pen']);

/** Watches the pointer kind and keeps the body class in step; a mouse brings the D-pad back. */
export class TouchMode {
  private readonly listeners = new Set<() => void>();
  private readonly state: TouchState;
  private readonly query: MediaQueryList | null;

  constructor() {
    this.query = typeof window.matchMedia === 'function' ? window.matchMedia(COARSE_QUERY) : null;
    this.state = new TouchState(this.query?.matches ?? false);
    this.query?.addEventListener('change', this.onQueryChange);
    window.addEventListener('pointerdown', this.onPointerDown, { capture: true, passive: true });
    this.apply();
  }

  /** True when the page should show touch controls: the last pointer used was a finger. */
  isTouch(): boolean {
    return this.state.isTouch();
  }

  /** True when the device's main pointer is a finger, which is what the landscape hint needs. */
  isCoarsePrimary(): boolean {
    return this.state.isCoarsePrimary();
  }

  /** Calls back whenever touch mode or the primary pointer changes. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private readonly onQueryChange = (event: MediaQueryListEvent): void => {
    this.settle(this.state.setCoarse(event.matches));
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (POINTER_KINDS.has(event.pointerType)) {
      this.settle(this.state.pointer(event.pointerType as PointerKind));
    }
  };

  /** Puts the touch class on the body and tells listeners when something changed. */
  private settle(changed: boolean): void {
    this.apply();
    if (changed) for (const listener of [...this.listeners]) listener();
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
