/**
 * Shows one menu screen at a time. A single window key listener serves every screen, so moving
 * between screens adds no listeners, and each screen gets a dispose call as it leaves. The current
 * screen's name goes on the body, which is how the page footer knows it is outside a match. Held-key
 * repeats are dropped for every key but the ones that move focus, and while no screen shows (a match
 * is running) the key goes to an optional match handler, so the router stays the one key listener.
 */

import { shouldDeliverKey } from './keyRepeat';

/** One menu screen. */
export interface Screen {
  /** Short name for styling, such as "title". */
  name: string;
  node: HTMLElement;
  onKey?(event: KeyboardEvent): void;
  /** Called once the node is in the page; a good moment to move focus. */
  onShown?(): void;
  dispose?(): void;
}

/** Keys that activate a focused button, which the browser would repeat while they are held. */
const ACTIVATION_KEYS: ReadonlySet<string> = new Set(['Enter', 'Space', 'NumpadEnter']);

/** Keys that move or leave on a menu; each one gets the navigation cue. */
const NAVIGATION_KEYS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyJ',
  'Comma',
  'Escape',
]);

/** Swaps screens inside a root element. */
export class Router {
  private readonly root: HTMLElement;
  private current: Screen | null = null;
  private inputEnabled = true;

  /** Called for each navigation key press and each click on a menu button; absent means silent. */
  private readonly onCue: (() => void) | undefined;

  /** Receives the keys pressed while no screen shows; absent means they are ignored. */
  private readonly onMatchKey: ((event: KeyboardEvent) => void) | undefined;

  constructor(root: HTMLElement, onCue?: () => void, onMatchKey?: (event: KeyboardEvent) => void) {
    this.root = root;
    this.onCue = onCue;
    this.onMatchKey = onMatchKey;
    window.addEventListener('keydown', this.onKeyDown);
    root.addEventListener('click', this.onClick);
  }

  /** Turns key delivery off or on, for while a notice covers the page. */
  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
  }

  /** Disposes the current screen and shows the next. */
  show(screen: Screen): void {
    this.clear();
    this.current = screen;
    document.body.dataset.screen = screen.name;
    this.root.append(screen.node);
    screen.onShown?.();
  }

  /** Disposes the current screen and shows none, for when a match takes over. */
  clear(): void {
    const leaving = this.current;
    this.current = null;
    delete document.body.dataset.screen;
    leaving?.dispose?.();
    leaving?.node.remove();
  }

  /** Hands a key press to the current screen, or to the match handler when none shows. */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.inputEnabled) return;
    if (event.repeat && ACTIVATION_KEYS.has(event.code)) event.preventDefault();
    if (!shouldDeliverKey(event.code, event.repeat)) return;
    if (this.current === null) {
      this.onMatchKey?.(event);
      return;
    }
    if (!event.repeat && NAVIGATION_KEYS.has(event.code)) this.onCue?.();
    this.current.onKey?.(event);
  };

  /** A click on a button, which also covers Enter and Space on a focused button. */
  private readonly onClick = (event: MouseEvent): void => {
    if (this.current === null) return;
    if (event.target instanceof Element && event.target.closest('button') !== null) this.onCue?.();
  };
}
