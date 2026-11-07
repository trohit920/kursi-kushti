/**
 * The one small note that a phone held upright gets a bigger view sideways. The game plays in either
 * orientation, so this never pauses or covers anything: it sits in a corner of the menus, goes by itself
 * or when dismissed, and never shows again on that device.
 */

import { shouldOfferLandscapeHint } from '../input/touch';
import type { ViewportSize } from '../render/viewportModel';
import { LANDSCAPE_HINT_LINE } from './copy';

const HINT_ID = 'landscape-hint';
const DISMISS_LABEL = 'Dismiss';
const DISMISS_MARK = '×';
const SEEN_KEY = 'neta-brawls-landscape-hint-seen';
const SEEN_VALUE = '1';
/** How long the hint stays if nobody dismisses it, in ms. */
const SHOWN_MS = 8000;

/** What the hint needs from the rest of the app. */
export interface LandscapeHintDeps {
  size(): ViewportSize;
  isCoarsePrimary(): boolean;
  matchRunning(): boolean;
  /** Where the "seen" mark is kept; null when the browser blocks storage. */
  store: Pick<Storage, 'getItem' | 'setItem'> | null;
}

/** Offers the hint once, the first moment it fits. */
export class LandscapeHint {
  private readonly deps: LandscapeHintDeps;
  private node: HTMLElement | null = null;
  private offered = false;

  constructor(deps: LandscapeHintDeps) {
    this.deps = deps;
    this.offered = this.seenBefore();
  }

  /** Looks at the page again, and shows the hint if now is the moment. */
  update(): void {
    const { deps } = this;
    if (this.node !== null) {
      if (deps.size().height <= deps.size().width) this.hide();
      return;
    }
    const wanted = shouldOfferLandscapeHint(
      deps.size(),
      deps.isCoarsePrimary(),
      this.offered,
      deps.matchRunning(),
    );
    if (wanted) this.show();
  }

  /** Whether an earlier visit already saw it; a blocked store just means it may show again. */
  private seenBefore(): boolean {
    try {
      return this.deps.store?.getItem(SEEN_KEY) === SEEN_VALUE;
    } catch {
      return false;
    }
  }

  /** Marks it seen, for this page and the next visit. */
  private markSeen(): void {
    this.offered = true;
    try {
      this.deps.store?.setItem(SEEN_KEY, SEEN_VALUE);
    } catch {
      return;
    }
  }

  /** Puts the hint up, with its timer. */
  private show(): void {
    this.markSeen();
    const node = document.createElement('div');
    node.id = HINT_ID;
    node.setAttribute('role', 'status');
    const line = document.createElement('span');
    line.textContent = LANDSCAPE_HINT_LINE;
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', DISMISS_LABEL);
    dismiss.textContent = DISMISS_MARK;
    dismiss.addEventListener('click', (event) => {
      event.stopPropagation();
      this.hide();
    });
    node.append(line, dismiss);
    document.body.append(node);
    this.node = node;
    window.setTimeout(() => this.hide(), SHOWN_MS);
  }

  /** Takes the hint down for good. */
  private hide(): void {
    this.node?.remove();
    this.node = null;
  }
}
