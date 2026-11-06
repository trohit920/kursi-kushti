/**
 * The left-thumb joystick shown on touch devices in place of the D-pad. A thumb on it is turned into
 * the four direction keys, diagonals included, and handed to KeyboardInput as on-screen presses, so
 * the game still reads one input path. One pointer at a time steers it, tracked by id, so the other
 * thumb can punch while this one walks.
 */

import type { KeyboardInput, KeyLayout } from '../input/keyboard';
import { NO_STICK, type StickDirs, stickDirections } from '../input/touch';

const DIRECTIONS = ['left', 'right', 'up', 'down'] as const;
const ACTIVE_CLASS = 'active';
/** Share of the base's half-width the knob may travel, so it stays inside the ring. */
const KNOB_TRAVEL = 0.62;
const PRIMARY_MOUSE_BUTTON = 0;

/** Captures a pointer; one the browser no longer knows is ignored, not thrown. */
function capture(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
}

/** A joystick that feeds direction keys into a KeyboardInput. */
export class Joystick {
  readonly root = document.createElement('div');
  private readonly knob = document.createElement('div');
  private readonly keyboard: KeyboardInput;
  private readonly layout: KeyLayout;
  private pointerId: number | null = null;
  private centerX = 0;
  private centerY = 0;
  private radius = 1;
  private dirs: StickDirs = NO_STICK;

  constructor(keyboard: KeyboardInput, layout: KeyLayout) {
    this.keyboard = keyboard;
    this.layout = layout;
    this.root.className = 'joystick';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Move stick');
    this.knob.className = 'joystick-knob';
    this.root.append(this.knob);
    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onEnd);
    this.root.addEventListener('pointercancel', this.onEnd);
    this.root.addEventListener('lostpointercapture', this.onEnd);
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
    this.root.addEventListener('selectstart', (event) => event.preventDefault());
  }

  /** Lets go of the stick: every direction comes up and the knob returns to the middle. */
  release(): void {
    this.pointerId = null;
    this.apply(NO_STICK);
    this.knob.style.transform = '';
    this.root.classList.remove(ACTIVE_CLASS);
  }

  /** Releases the stick and removes it from the page. */
  dispose(): void {
    this.release();
    this.root.remove();
  }

  private readonly onDown = (event: PointerEvent): void => {
    event.preventDefault();
    if (this.pointerId !== null) return;
    if (event.pointerType === 'mouse' && event.button !== PRIMARY_MOUSE_BUTTON) return;
    const box = this.root.getBoundingClientRect();
    this.centerX = box.left + box.width / 2;
    this.centerY = box.top + box.height / 2;
    this.radius = box.width / 2;
    this.pointerId = event.pointerId;
    capture(this.root, event.pointerId);
    this.root.classList.add(ACTIVE_CLASS);
    this.move(event);
  };

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.move(event);
  };

  private readonly onEnd = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.release();
  };

  /** Follows the thumb: draws the knob and presses or lets go of the direction keys. */
  private move(event: PointerEvent): void {
    const dx = event.clientX - this.centerX;
    const dy = event.clientY - this.centerY;
    const length = Math.hypot(dx, dy);
    const reach = this.radius * KNOB_TRAVEL;
    const scale = length > reach ? reach / length : 1;
    this.knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    this.apply(stickDirections(this.dirs, dx, dy, this.radius));
  }

  /** Presses and releases the keys that changed between the held directions and the next ones. */
  private apply(next: StickDirs): void {
    for (const direction of DIRECTIONS) {
      if (next[direction] === this.dirs[direction]) continue;
      const code = this.layout[direction][0];
      if (code === undefined) continue;
      if (next[direction]) this.keyboard.pressVirtual(code);
      else this.keyboard.releaseVirtual(code);
    }
    this.dirs = next;
  }
}
