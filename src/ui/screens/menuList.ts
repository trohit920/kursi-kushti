/**
 * A keyboard-first list of real buttons. Arrow keys or WASD move focus and wrap, J or Enter or Space
 * activate, and a mouse hover moves focus too, so there is only ever one highlight. An optional arm
 * delay keeps the buttons inert for a moment, so keys still being mashed cannot press them.
 */

import { rematchArmed } from '../rematchGuard';

/** One entry of the list. */
export interface MenuItem {
  label: string;
  /** Optional second line, such as a difficulty's one-liner. */
  note?: string;
  /** Optional small tag, such as why the entry cannot be used; it also dims the label. */
  tag?: string;
  /** Called when the entry gets focus. */
  onFocus?(): void;
  onSelect(): void;
}

const NEXT_KEYS: ReadonlySet<string> = new Set(['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD']);
const PREVIOUS_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA']);
const ACTIVATE_KEY = 'KeyJ';

/** A built list. */
export class MenuList {
  readonly node = document.createElement('div');
  private readonly buttons: HTMLButtonElement[];
  private readonly armDelayMs: number;
  private shownAtMs: number | null = null;
  private armTimer: number | null = null;

  constructor(items: readonly MenuItem[], className: string, armDelayMs = 0) {
    this.armDelayMs = armDelayMs;
    this.node.className = className;
    this.buttons = items.map((item) => this.buildButton(item));
    this.node.append(...this.buttons);
  }

  /** Starts the arm delay if there is one, then focuses the first button. */
  onShown(): void {
    if (this.armDelayMs === 0) {
      this.buttons[0]?.focus();
      return;
    }
    this.shownAtMs = performance.now();
    for (const button of this.buttons) button.disabled = true;
    this.armTimer = window.setTimeout(() => {
      for (const button of this.buttons) button.disabled = false;
      this.buttons[0]?.focus();
    }, this.armDelayMs);
  }

  /** Moves focus or activates; returns true when the key was used. */
  onKey(event: KeyboardEvent): boolean {
    if (NEXT_KEYS.has(event.code)) return this.moveFocus(event, 1);
    if (PREVIOUS_KEYS.has(event.code)) return this.moveFocus(event, -1);
    if (event.code !== ACTIVATE_KEY || event.repeat) return false;
    const focused = this.buttons.find((button) => button === document.activeElement);
    focused?.click();
    return focused !== undefined;
  }

  /** Cancels a pending arm timer. */
  dispose(): void {
    if (this.armTimer !== null) window.clearTimeout(this.armTimer);
    this.armTimer = null;
  }

  /** Builds one wired button. */
  private buildButton(item: MenuItem): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-item';
    const label = document.createElement('span');
    label.className = 'menu-item-label';
    label.textContent = item.label;
    button.append(label);
    if (item.note !== undefined) {
      const note = document.createElement('span');
      note.className = 'menu-item-note';
      note.textContent = item.note;
      button.append(note);
    }
    if (item.tag !== undefined) {
      button.classList.add('blocked');
      const tag = document.createElement('span');
      tag.className = 'menu-item-tag';
      tag.textContent = item.tag;
      button.append(tag);
    }
    if (item.onFocus !== undefined) button.addEventListener('focus', item.onFocus);
    button.addEventListener('click', () => {
      if (this.armDelayMs > 0 && !rematchArmed(this.shownAtMs, performance.now())) return;
      item.onSelect();
    });
    button.addEventListener('mouseenter', () => button.focus());
    return button;
  }

  /** Moves focus one step, wrapping; with nothing focused yet it lands on the first button. */
  private moveFocus(event: KeyboardEvent, delta: number): boolean {
    event.preventDefault();
    const count = this.buttons.length;
    const active = document.activeElement;
    const index = active instanceof HTMLButtonElement ? this.buttons.indexOf(active) : -1;
    const next = index < 0 ? 0 : (index + delta + count) % count;
    this.buttons[next]?.focus();
    return true;
  }
}
