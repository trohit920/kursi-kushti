/**
 * Keyboard input: pure functions turn key codes into held sets and held sets into input frames,
 * and KeyboardInput adapts browser events onto them. A key tapped and released between two reads
 * is still reported once, so a quick tap on a slow frame is never lost.
 */

import { type InputFrame, NO_INPUT } from '../core/types';

/** Key codes (KeyboardEvent.code) bound to each button of an input frame. */
export type KeyLayout = Readonly<Record<keyof InputFrame, readonly string[]>>;

const BUTTONS = Object.keys(NO_INPUT) as ReadonlyArray<keyof InputFrame>;

/** Key layouts of player 1 and player 2. */
export const KEY_LAYOUTS: readonly [KeyLayout, KeyLayout] = [
  {
    left: ['KeyA'],
    right: ['KeyD'],
    jump: ['KeyW', 'Space'],
    punch: ['KeyJ'],
    kick: ['KeyK'],
    special: ['KeyL'],
    super: ['KeyI'],
    parry: ['ShiftLeft'],
  },
  {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    jump: ['ArrowUp'],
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

/** Tracks held keys from browser events and hands them to the game once per simulation step. */
export class KeyboardInput {
  private held: ReadonlySet<string> = clearHeld();
  private tapped: ReadonlySet<string> = clearHeld();
  private detach: (() => void) | null = null;

  /** Records a key going down or up. */
  handleKey(code: string, isDown: boolean): void {
    this.held = applyKeyEvent(this.held, code, isDown);
    if (isDown) this.tapped = applyKeyEvent(this.tapped, code, true);
  }

  /** Forgets every held key and pending tap. */
  releaseAll(): void {
    this.held = clearHeld();
    this.tapped = clearHeld();
  }

  /** Returns the keys down now or tapped since the last read, and clears the tapped keys. */
  read(): ReadonlySet<string> {
    const snapshot = new Set([...this.held, ...this.tapped]);
    this.tapped = clearHeld();
    return snapshot;
  }

  /** Starts listening to the window; keys stop being held when focus or visibility is lost. */
  attach(target: Window): void {
    const onKey = (event: KeyboardEvent): void => {
      this.handleKey(event.code, event.type === 'keydown');
      const onButton = event.target instanceof HTMLButtonElement;
      if (GAME_KEYS.has(event.code) && !onButton) event.preventDefault();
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
