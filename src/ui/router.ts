/**
 * Shows one menu screen at a time. A single window key listener serves every screen, so moving
 * between screens adds no listeners, and each screen gets a dispose call as it leaves. The current
 * screen's name goes on the body, which is how the page footer knows it is outside a match.
 */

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

/** Swaps screens inside a root element. */
export class Router {
  private readonly root: HTMLElement;
  private current: Screen | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    window.addEventListener('keydown', this.onKeyDown);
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

  /** Hands a key press to the current screen; a held activation key does not click again. */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.current === null) return;
    if (event.repeat && ACTIVATION_KEYS.has(event.code)) {
      event.preventDefault();
      return;
    }
    this.current.onKey?.(event);
  };
}
