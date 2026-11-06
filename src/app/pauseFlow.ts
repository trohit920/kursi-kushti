/**
 * Connects the pause rules to the real game: Esc, the on-screen button and a hidden tab ask for a
 * pause; freezing stops the game and ducks the music; the pause screens go on the router; and a quit
 * ends the match and any run with no award. It holds no rules of its own, only the wiring.
 */

import type { AudioManager } from '../audio/audioManager';
import type { PauseAction } from '../ui/pauseModel';
import type { Router } from '../ui/router';
import { pauseScreen, quitConfirmScreen } from '../ui/screens/pause';
import type { Game } from './game';
import { PauseController } from './pauseController';
import type { RunFlow } from './runFlow';

const PAUSE_KEY = 'Escape';

/** What the pause wiring needs from the rest of the app. */
export interface PauseFlowDeps {
  game: Game;
  audio: AudioManager;
  router: Router;
  runs: RunFlow;
  /** Shows the Options screen over the paused match; onBack returns to the pause menu. */
  showOptions(onBack: () => void): void;
  /** Goes to the main menu once the match has been dropped. */
  goToMenu(): void;
}

/** The pause flow of the one running match. */
export class PauseFlow {
  private readonly controller: PauseController;
  private readonly deps: PauseFlowDeps;

  constructor(deps: PauseFlowDeps) {
    this.deps = deps;
    this.controller = new PauseController({
      matchRunning: () => deps.game.isRunning(),
      quitNeedsConfirm: () => deps.runs.isActive(),
      freeze: () => this.freeze(),
      thaw: () => this.thaw(),
      show: (view) => this.show(view),
      leave: () => this.quit(),
    });
  }

  /** Asks for a pause action. */
  request(action: PauseAction): void {
    this.controller.request(action);
  }

  /** Forgets any pause, for a match that starts or ends on its own. */
  reset(): void {
    this.controller.reset();
    this.deps.audio.setDucked(false);
  }

  /** Esc during a match opens the pause menu. */
  onMatchKey(event: KeyboardEvent): void {
    if (event.code !== PAUSE_KEY) return;
    event.preventDefault();
    this.request('toggle');
  }

  /** A hidden tab pauses the match; coming back does not resume it. */
  onVisibility(hidden: boolean): void {
    if (hidden) this.request('hide');
  }

  /** Stops the simulation and quietens the music. */
  private freeze(): void {
    this.deps.game.pause();
    this.deps.audio.setDucked(true);
  }

  /** Takes the pause screens down and carries the match on. */
  private thaw(): void {
    this.deps.router.clear();
    this.deps.audio.setDucked(false);
    this.deps.game.resume();
  }

  /** Shows one of the pause views. */
  private show(view: 'menu' | 'options' | 'confirmQuit'): void {
    const { router } = this.deps;
    if (view === 'options') {
      this.deps.showOptions(() => this.request('back'));
    } else if (view === 'confirmQuit') {
      router.show(
        quitConfirmScreen({
          onKeep: () => this.request('back'),
          onQuit: () => this.request('quit'),
        }),
      );
    } else {
      router.show(
        pauseScreen({
          onResume: () => this.request('resume'),
          onOptions: () => this.request('options'),
          onQuit: () => this.request('quit'),
        }),
      );
    }
  }

  /** Ends the match and any run with no award, cuts the sound and returns to the menu. */
  private quit(): void {
    this.deps.runs.abandon();
    this.deps.game.stop();
    this.deps.audio.cutSfx();
    this.deps.audio.setDucked(false);
    this.deps.goToMenu();
  }
}
