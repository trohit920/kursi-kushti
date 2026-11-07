/**
 * A keyboard-first list of real buttons. Arrow keys or WASD move focus and wrap, J or Enter or Space
 * activate, and a mouse hover moves focus too, so there is only ever one highlight. An optional arm
 * delay keeps the buttons inert until the game keys have gone quiet, so a mash cannot press them; a
 * list that opens early still takes a deliberate finger or mouse, and looks armed for it.
 */

import { isGameKey } from '../../input/keyboard';
import { heldInputs } from '../heldWatch';
import { quietSinceAfterKey, rematchPressCounts } from '../rematchGuard';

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
  private readonly opensEarly: boolean;
  private heldOnArrival = false;
  private quietSinceMs: number | null = null;
  private armTimer: number | null = null;

  constructor(items: readonly MenuItem[], className: string, armDelayMs = 0, opensEarly = false) {
    this.armDelayMs = armDelayMs;
    this.opensEarly = opensEarly;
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
    this.quietSinceMs = performance.now();
    this.heldOnArrival = heldInputs().anyHeld();
    const inert = !this.opensEarly || this.heldOnArrival;
    for (const button of this.buttons) button.disabled = inert;
    this.startArmTimer();
  }

  /** Moves focus or activates; returns true when the key was used. */
  onKey(event: KeyboardEvent): boolean {
    if (this.armTimer !== null && isGameKey(event.code) && !event.repeat) this.noteMash();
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

  /** Arms the buttons once the delay has passed with no timer restart. */
  private startArmTimer(): void {
    this.armTimer = window.setTimeout(() => {
      this.armTimer = null;
      for (const button of this.buttons) button.disabled = false;
      this.buttons[0]?.focus();
    }, this.armDelayMs);
  }

  /** A game key pressed while arming: the quiet window starts again from now. */
  private noteMash(): void {
    const now = performance.now();
    this.quietSinceMs = quietSinceAfterKey(this.quietSinceMs, now);
    if (this.armTimer !== null) window.clearTimeout(this.armTimer);
    this.startArmTimer();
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
    button.addEventListener('click', (event) => {
      if (this.armDelayMs > 0 && !this.pressCounts(event)) return;
      item.onSelect();
    });
    button.addEventListener('mouseenter', () => button.focus());
    return button;
  }

  /** Whether a click counts: a real pointer's has a detail, and began here, as this button is new. */
  private pressCounts(event: MouseEvent): boolean {
    return rematchPressCounts({
      quietSinceMs: this.quietSinceMs,
      nowMs: performance.now(),
      byPointer: event.detail > 0,
      opensEarly: this.opensEarly,
      heldOnArrival: this.heldOnArrival,
    });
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
