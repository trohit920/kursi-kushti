/**
 * A keyboard-first list of real buttons. Arrow keys or WASD move focus and wrap, J or Enter or Space
 * activate, and a mouse hover moves focus too, so there is only ever one highlight. An optional arm
 * delay keeps the buttons inert and dim until the page has gone quiet, so a mash by key or finger cannot
 * press them; a list that opens early still takes a deliberate finger or mouse, and looks armed for it.
 */

import { pressWatch } from '../heldWatch';
import { arrivalOpensEarly, quietSinceAfterKey, rematchPressCounts } from '../rematchGuard';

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
const ARMING_CLASS = 'arming';
const ARIA_DISABLED = 'aria-disabled';

/** A built list. */
export class MenuList {
  readonly node = document.createElement('div');
  private readonly buttons: HTMLButtonElement[];
  private readonly armDelayMs: number;
  private readonly opensEarly: boolean;
  private openEarly = false;
  private arrivedMs = 0;
  private stopWatchingPresses: (() => void) | null = null;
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
    const presses = pressWatch();
    this.arrivedMs = performance.now();
    this.quietSinceMs = this.arrivedMs;
    this.openEarly =
      this.opensEarly &&
      arrivalOpensEarly({
        nowMs: this.arrivedMs,
        lastPressMs: presses.lastPressMs(),
        arrivedByClick: presses.inClick(),
        held: presses.held.anyHeld(),
      });
    this.showArming(!this.openEarly);
    this.stopWatchingPresses = presses.onPress(() => this.noteMash());
    this.startArmTimer();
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

  /** Cancels a pending arm timer and stops watching for presses. */
  dispose(): void {
    if (this.armTimer !== null) window.clearTimeout(this.armTimer);
    this.armTimer = null;
    this.stopWatchingPresses?.();
    this.stopWatchingPresses = null;
  }

  /** Arms the buttons once the delay has passed with no timer restart. */
  private startArmTimer(): void {
    this.armTimer = window.setTimeout(() => {
      this.armTimer = null;
      this.stopWatchingPresses?.();
      this.stopWatchingPresses = null;
      this.showArming(false);
      this.buttons[0]?.focus();
    }, this.armDelayMs);
  }

  /** Dims the buttons while a press would be refused; a disabled button would hide presses from the page. */
  private showArming(arming: boolean): void {
    for (const button of this.buttons) {
      button.classList.toggle(ARMING_CLASS, arming);
      if (arming) button.setAttribute(ARIA_DISABLED, 'true');
      else button.removeAttribute(ARIA_DISABLED);
    }
  }

  /** A press while arming: the quiet window starts again from now. */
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
      openEarly: this.openEarly,
      arrivedMs: this.arrivedMs,
      pressBeganMs: pressWatch().lastPressMs() ?? this.arrivedMs,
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
