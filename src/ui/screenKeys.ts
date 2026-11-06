/**
 * On-screen keyboard keys for mouse, pen and touch play. screenKeyLayout derives the keys from the
 * player 1 layout so labels cannot drift from real bindings, and ScreenKeys turns pointer events
 * on its buttons into KeyboardInput virtual presses, tracking each pointer by id for multi-touch.
 */

import type { InputFrame } from '../core/types';
import type { KeyboardInput, KeyLayout } from '../input/keyboard';

/** Where a key sits: a D-pad diamond slot, a face-button diamond slot, or the shoulder pill. */
export type ScreenKeySlot =
  | 'dpadTop'
  | 'dpadLeft'
  | 'dpadRight'
  | 'faceTop'
  | 'faceLeft'
  | 'faceRight'
  | 'faceBottom'
  | 'shoulder';

/** One on-screen key: its code, large label, action, small caption and slot (CSS places it). */
export interface ScreenKeyDef {
  code: string;
  label: string;
  caption: string;
  action: keyof InputFrame;
  slot: ScreenKeySlot;
}

/** Slot per action: movement on the D-pad, attacks on the face diamond, parry on the shoulder. */
const SLOTS: Readonly<Record<keyof InputFrame, ScreenKeySlot>> = {
  jump: 'dpadTop',
  left: 'dpadLeft',
  right: 'dpadRight',
  super: 'faceTop',
  punch: 'faceLeft',
  special: 'faceRight',
  kick: 'faceBottom',
  parry: 'shoulder',
};
/** Slots that belong to the left D-pad cluster. */
const DPAD_SLOTS: ReadonlySet<ScreenKeySlot> = new Set(['dpadTop', 'dpadLeft', 'dpadRight']);
/** Slots that form the right-hand face-button diamond. */
const FACE_SLOTS: ReadonlySet<ScreenKeySlot> = new Set([
  'faceTop',
  'faceLeft',
  'faceRight',
  'faceBottom',
]);
const CAPTIONS: Readonly<Record<keyof InputFrame, string>> = {
  left: 'Left',
  right: 'Right',
  jump: 'Jump',
  punch: 'Punch',
  kick: 'Kick',
  special: 'Special',
  super: 'Super',
  parry: 'Parry',
};
const KEY_CODE_PREFIX = 'Key';
const SHIFT_CODE_PREFIX = 'Shift';
const SHIFT_LABEL = 'Shift';
const PRIMARY_MOUSE_BUTTON = 0;
const DOWN_CLASS = 'down';
const SINGLE_LETTER_LENGTH = 1;

/** Short label for a key code: KeyJ gives J, ShiftLeft gives Shift, anything else is unchanged. */
function labelForCode(code: string): string {
  if (code.startsWith(KEY_CODE_PREFIX)) return code.slice(KEY_CODE_PREFIX.length);
  if (code.startsWith(SHIFT_CODE_PREFIX)) return SHIFT_LABEL;
  return code;
}

/** Returns the on-screen keys for a layout: one key per action, each with its diamond slot. */
export function screenKeyLayout(layout: KeyLayout): ScreenKeyDef[] {
  return (Object.keys(SLOTS) as Array<keyof InputFrame>).map((action) => {
    const code = layout[action][0] ?? '';
    return {
      code,
      label: labelForCode(code),
      caption: CAPTIONS[action],
      action,
      slot: SLOTS[action],
    };
  });
}

/** Builds one key button; the accessible name reads like "Punch, key J". */
function buildButton(def: ScreenKeyDef): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'screen-key';
  button.tabIndex = -1;
  button.dataset.code = def.code;
  button.dataset.slot = def.slot;
  button.setAttribute('aria-label', `${def.caption}, key ${def.label}`);
  const letter = document.createElement('span');
  letter.className = 'screen-key-letter';
  letter.textContent = def.label;
  if (def.label.length > SINGLE_LETTER_LENGTH) letter.classList.add('word');
  const caption = document.createElement('span');
  caption.className = 'screen-key-caption';
  caption.textContent = def.caption;
  button.append(letter, caption);
  return button;
}

/** Captures a pointer on a button; a pointer the browser no longer knows is ignored, not thrown. */
function capturePointer(button: HTMLButtonElement, pointerId: number): void {
  try {
    button.setPointerCapture(pointerId);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
}

/** The on-screen key clusters; presses feed KeyboardInput so the game reads one input path. */
export class ScreenKeys {
  private readonly keyboard: KeyboardInput;
  private readonly root = document.createElement('div');
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly pointerCodes = new Map<number, string>();
  private readonly lastDown = new Map<string, boolean>();
  private shown = true;

  constructor(parent: HTMLElement, keyboard: KeyboardInput, layout: KeyLayout) {
    this.keyboard = keyboard;
    this.root.id = 'screen-keys';
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
    this.root.addEventListener('selectstart', (event) => event.preventDefault());
    const keys = screenKeyLayout(layout);
    const inSlots = (slots: ReadonlySet<ScreenKeySlot>): ScreenKeyDef[] =>
      keys.filter((key) => slots.has(key.slot));
    const fight = document.createElement('div');
    fight.className = 'screen-keys-fight';
    fight.append(
      ...keys.filter((key) => key.slot === 'shoulder').map((key) => this.buildKey(key)),
      this.buildCluster(inSlots(FACE_SLOTS), 'face'),
    );
    this.root.append(this.buildCluster(inSlots(DPAD_SLOTS), 'dpad'), fight);
    parent.append(this.root);
    window.addEventListener('blur', () => this.releasePointers());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releasePointers();
    });
  }

  /** Shows or hides the keys and lights each one that is held, physically or on screen. */
  update(visible: boolean): void {
    if (visible !== this.shown) {
      this.shown = visible;
      this.root.hidden = !visible;
      if (!visible) this.releasePointers();
    }
    if (!visible) return;
    for (const [code, button] of this.buttons) {
      const down = this.keyboard.isHeld(code);
      if (this.lastDown.get(code) === down) continue;
      this.lastDown.set(code, down);
      button.classList.toggle(DOWN_CLASS, down);
    }
  }

  /** Builds a labelled group of buttons and wires their pointer events. */
  private buildCluster(defs: readonly ScreenKeyDef[], name: string): HTMLElement {
    const cluster = document.createElement('div');
    cluster.className = `screen-keys-cluster ${name}`;
    cluster.append(...defs.map((def) => this.buildKey(def)));
    return cluster;
  }

  /** Builds one wired button and registers it for lighting. */
  private buildKey(def: ScreenKeyDef): HTMLButtonElement {
    const button = buildButton(def);
    this.buttons.set(def.code, button);
    this.wire(button, def.code);
    return button;
  }

  /** Connects pointer down, up, cancel and lost-capture on a button to its key code. */
  private wire(button: HTMLButtonElement, code: string): void {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (event.pointerType === 'mouse' && event.button !== PRIMARY_MOUSE_BUTTON) return;
      this.press(event.pointerId, code);
      capturePointer(button, event.pointerId);
    });
    const release = (event: PointerEvent): void => this.release(event.pointerId);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }

  /** Starts holding a code for a pointer; the key goes down with its first pointer. */
  private press(pointerId: number, code: string): void {
    if (this.pointerCodes.has(pointerId)) return;
    this.pointerCodes.set(pointerId, code);
    if (this.countFor(code) === 1) this.keyboard.pressVirtual(code);
  }

  /** Lets go of a pointer's code; the key comes up with its last pointer. */
  private release(pointerId: number): void {
    const code = this.pointerCodes.get(pointerId);
    if (code === undefined) return;
    this.pointerCodes.delete(pointerId);
    if (this.countFor(code) === 0) this.keyboard.releaseVirtual(code);
  }

  /** Number of pointers currently holding a code. */
  private countFor(code: string): number {
    let count = 0;
    for (const held of this.pointerCodes.values()) if (held === code) count += 1;
    return count;
  }

  /** Releases every pointer, used on blur, hidden tab and when the keys are hidden. */
  private releasePointers(): void {
    for (const pointerId of [...this.pointerCodes.keys()]) this.release(pointerId);
  }
}
