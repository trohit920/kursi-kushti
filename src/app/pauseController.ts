/**
 * Drives the pause flow for a running match: which pause view is up, and what freezing, thawing,
 * showing a view or leaving the match means. The rules come from pauseTransition; the host does the
 * real work, so this file holds no page or game state of its own beyond the current view.
 */

import { type PauseAction, type PauseView, pauseTransition } from '../ui/pauseModel';

/** What the pause flow needs from the app. */
export interface PauseHost {
  /** True while a match is running, which is the only time there is anything to pause. */
  matchRunning(): boolean;
  /** True when quitting would end a run, so it must be asked about first. */
  quitNeedsConfirm(): boolean;
  /** Freezes the match and ducks the music. */
  freeze(): void;
  /** Takes the pause views down, unfreezes the match and brings the music back. */
  thaw(): void;
  /** Shows one of the pause views. */
  show(view: 'menu' | 'options' | 'confirmQuit'): void;
  /** Ends the match without an award and goes to the menu. */
  leave(): void;
}

/** Runs the pause views for one match at a time. */
export class PauseController {
  private view: PauseView = 'playing';
  private readonly host: PauseHost;

  constructor(host: PauseHost) {
    this.host = host;
  }

  /** The view now up; "playing" means none. */
  current(): PauseView {
    return this.view;
  }

  /** Forgets any pause, for when a match starts or ends by itself. */
  reset(): void {
    this.view = 'playing';
  }

  /** Applies one action; does nothing when there is no match to pause or the action changes nothing. */
  request(action: PauseAction): void {
    if (this.view === 'playing' && !this.host.matchRunning()) return;
    const next = pauseTransition(this.view, action, this.host.quitNeedsConfirm());
    if (next === this.view) return;
    const before = this.view;
    this.view = next;
    if (next === 'left') this.leave();
    else if (next === 'playing') this.host.thaw();
    else this.enter(before, next);
  }

  /** Shows a pause view, freezing the match first when it was still playing. */
  private enter(before: PauseView, next: 'menu' | 'options' | 'confirmQuit'): void {
    if (before === 'playing') this.host.freeze();
    this.host.show(next);
  }

  /** Leaves the match and goes back to having no pause. */
  private leave(): void {
    this.view = 'playing';
    this.host.leave();
  }
}
