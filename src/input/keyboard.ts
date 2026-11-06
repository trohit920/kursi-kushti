/**
 * Keyboard input: pure functions turn key codes into held sets and held sets into input frames,
 * and KeyboardInput adapts browser events onto them. A key tapped and released between two reads
 * is still reported once, so a quick tap on a slow frame is never lost.
 */

import { type InputFrame, NO_INPUT } from '../core/types';

/** Key codes (KeyboardEvent.code) bound to each button of an input frame. */
export type KeyLayout = Readonly<Record<keyof InputFrame, readonly string[]>>;

const BUTTONS = Object.keys(NO_INPUT) as ReadonlyArray<keyof InputFrame>;

/**
 * Key layouts of player 1 and player 2. Directions are world axes: up walks away from the camera.
 * Player 2 does not jump on Right Ctrl, the other key offered for it: with it held, player 1 pressing
 * W is Ctrl+W, which closes the tab, and a page cannot stop that.
 */
export const KEY_LAYOUTS: readonly [KeyLayout, KeyLayout] = [
  {
    left: ['KeyA'],
    right: ['KeyD'],
    up: ['KeyW'],
    down: ['KeyS'],
    jump: ['Space'],
    punch: ['KeyJ'],
    kick: ['KeyK'],
    special: ['KeyL'],
    super: ['KeyI'],
    parry: ['ShiftLeft'],
  },
  {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    jump: ['Enter', 'NumpadEnter'],
    punch: ['Comma'],
    kick: ['Period'],
    special: ['Slash'],
    super: ['Semicolon'],
    parry: ['ShiftRight'],
  },
];

const GAME_KEYS: ReadonlySet<string> = new Set(
  KEY_LAYOUTS.flatMap((layout) => BUTTONS.flatMap((button) => layout[button])),
);

/** True for a key that is bound to some action of either player. */
export function isGameKey(code: string): boolean {
  return GAME_KEYS.has(code);
}

/** Returns the held set after a key goes down or up; the input set is left untouched. */
export function applyKeyEvent(
  held: ReadonlySet<string>,
  code: string,
  isDown: boolean,
): ReadonlySet<string> {
  const next = new Set(held);
  if (isDown) next.add(code);
  else next.delete(code);
  return next;
}

/** Returns an empty held set, used when the window loses focus or the tab is hidden. */
export function clearHeld(): ReadonlySet<string> {
  return new Set();
}

/** Builds one input frame for a player from the held keys. */
export function framesFromHeld(held: ReadonlySet<string>, layout: KeyLayout): InputFrame {
  const frame: InputFrame = { ...NO_INPUT };
  for (const button of BUTTONS) {
    frame[button] = layout[button].some((code) => held.has(code));
  }
  return frame;
}

/** What the keyboard needs to know about one browser key event. */
export interface KeyEventInfo {
  code: string;
  isDown: boolean;
  /** True for the auto-repeat events a held key keeps sending. */
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** True when a button has focus, where the browser should keep its own key handling. */
  onButton: boolean;
}

/** Codes of the Meta keys; browsers stop sending key ups for other keys while Meta is held. */
const META_CODES: ReadonlySet<string> = new Set(['MetaLeft', 'MetaRight']);

/** Tracks held keys from browser events and hands them to the game once per simulation step. */
export class KeyboardInput {
  private held: ReadonlySet<string> = clearHeld();
  private virtualHeld: ReadonlySet<string> = clearHeld();
  private tapped: ReadonlySet<string> = clearHeld();
  private detach: (() => void) | null = null;
  private suspended = false;

  /**
   * Records a key going down or up. The auto-repeat of a key that is not already held is ignored:
   * it means the key went down before this input was listening (held across a menu or a rematch),
   * or was let go of by release-all, and it must not act until it has been released and pressed.
   */
  handleKey(code: string, isDown: boolean, repeat = false): void {
    if (this.suspended || (isDown && repeat && !this.held.has(code))) return;
    this.held = applyKeyEvent(this.held, code, isDown);
    if (isDown) this.tapped = applyKeyEvent(this.tapped, code, true);
  }

  /** Takes one browser key event; returns true when the page's own handling should be stopped. */
  handleEvent(event: KeyEventInfo): boolean {
    if (!event.isDown && META_CODES.has(event.code)) this.releaseAll();
    this.handleKey(event.code, event.isDown, event.repeat);
    if (event.ctrlKey || event.metaKey) return false;
    return GAME_KEYS.has(event.code) && !event.onButton;
  }

  /** Holds a key from an on-screen button; a physical press of the same key is tracked apart. */
  pressVirtual(code: string): void {
    if (this.suspended) return;
    this.virtualHeld = applyKeyEvent(this.virtualHeld, code, true);
    this.tapped = applyKeyEvent(this.tapped, code, true);
  }

  /** Lets go of an on-screen button; the key stays held while the physical key is down. */
  releaseVirtual(code: string): void {
    this.virtualHeld = applyKeyEvent(this.virtualHeld, code, false);
  }

  /**
   * Stops taking input, for a pause: every key and press is forgotten now, and none is recorded
   * until it is lifted. Lifting forgets again, so a key pressed or still held through the pause, such
   * as the one that chose Resume, does not act until it has been released and pressed afresh.
   */
  setSuspended(suspended: boolean): void {
    this.releaseAll();
    this.suspended = suspended;
  }

  /** Whether a key is down now, from the physical keyboard or an on-screen button. */
  isHeld(code: string): boolean {
    return this.held.has(code) || this.virtualHeld.has(code);
  }

  /** Forgets every held key, on-screen press and pending tap. */
  releaseAll(): void {
    this.held = clearHeld();
    this.virtualHeld = clearHeld();
    this.tapped = clearHeld();
  }

  /** Returns the keys down now or tapped since the last read, and clears the tapped keys. */
  read(): ReadonlySet<string> {
    const snapshot = new Set([...this.held, ...this.virtualHeld, ...this.tapped]);
    this.tapped = clearHeld();
    return snapshot;
  }

  /** Starts listening to the window; keys stop being held when focus or visibility is lost. */
  attach(target: Window): void {
    const onKey = (event: KeyboardEvent): void => {
      const claimed = this.handleEvent({
        code: event.code,
        isDown: event.type === 'keydown',
        repeat: event.repeat,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        onButton: event.target instanceof HTMLButtonElement,
      });
      if (claimed) event.preventDefault();
    };
    const onBlur = (): void => this.releaseAll();
    const onVisibility = (): void => {
      if (target.document.hidden) this.releaseAll();
    };
    target.addEventListener('keydown', onKey);
    target.addEventListener('keyup', onKey);
    target.addEventListener('blur', onBlur);
    target.document.addEventListener('visibilitychange', onVisibility);
    this.detach = () => {
      target.removeEventListener('keydown', onKey);
      target.removeEventListener('keyup', onKey);
      target.removeEventListener('blur', onBlur);
      target.document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  /** Stops listening to the window. */
  dispose(): void {
    this.detach?.();
    this.detach = null;
  }
}
