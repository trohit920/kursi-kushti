/**
 * Entry point: shows the pre-match fighter pick, then wires the keyboard, view, HUD and game
 * together and starts a match against the AI. If WebGL is unavailable it shows a plain message
 * rather than a blank page.
 */

import './ui/styles.css';
import './ui/hudCombat.css';
import './ui/pick.css';
import type { WebGLRenderer } from 'three';
import { Game } from './app/game';
import { getFighterDef } from './core/data/fighters';
import type { GameEvent, MatchState } from './core/types';
import { KEY_LAYOUTS, KeyboardInput } from './input/keyboard';
import { MatchView, WebGlUnavailableError } from './render/matchView';
import { opponentFor, showFighterPick } from './ui/fighterPick';
import { Hud } from './ui/hud';
import { ScreenKeys } from './ui/screenKeys';

const FIRST_MATCH_SEED = 42;
const WEBGL_MESSAGE =
  'Neta Brawls needs WebGL. Please enable hardware acceleration or try another browser.';

declare global {
  interface Window {
    /** Dev-only hook for browser checks. */
    __neta?: {
      getState(): MatchState;
      renderer: WebGLRenderer;
      /** Every event of every simulation step since the match began. */
      eventLog: GameEvent[];
      /** Current camera shake offset in scene units. */
      shake(): { x: number; y: number };
      /** Replaces the match state, to set up a situation quickly. */
      setState(state: MatchState): void;
    };
  }
}

/** Finds a required element of the page. */
function requireElement<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (node === null) throw new MissingPageElementError(selector);
  return node;
}

/** Raised when index.html lacks an element the game relies on. */
class MissingPageElementError extends Error {
  constructor(selector: string) {
    super(`Missing page element: ${selector}`);
    this.name = 'MissingPageElementError';
  }
}

/** Replaces the game with the WebGL help message; the footer stays visible. */
function showWebGlMessage(): void {
  document.body.classList.add('no-webgl');
  requireElement<HTMLCanvasElement>('#stage').hidden = true;
  const message = document.createElement('p');
  message.className = 'webgl-error';
  message.setAttribute('role', 'alert');
  message.textContent = WEBGL_MESSAGE;
  document.body.append(message);
}

/** Creates the view, or returns null after showing the help message if WebGL is unavailable. */
function createViewOrExplain(fighterIds: readonly [string, string]): MatchView | null {
  try {
    return new MatchView(requireElement<HTMLCanvasElement>('#stage'), [
      getFighterDef(fighterIds[0]).visual,
      getFighterDef(fighterIds[1]).visual,
    ]);
  } catch (error) {
    if (!(error instanceof WebGlUnavailableError)) throw error;
    showWebGlMessage();
    return null;
  }
}

/** Exposes the dev-only hooks used by browser checks; production builds never call this. */
function exposeDevHooks(game: Game, view: MatchView, eventLog: GameEvent[]): void {
  window.__neta = {
    getState: () => game.getState(),
    renderer: view.renderer,
    eventLog,
    shake: () => view.shakeOffset(),
    setState: (state) => game.debugReplaceState(state),
  };
}

/** Starts a match with the player on the chosen fighter and the AI on the other. */
function startMatch(playerId: string): void {
  const fighterIds: [string, string] = [playerId, opponentFor(playerId)];
  const view = createViewOrExplain(fighterIds);
  if (view === null) return;
  const keyboard = new KeyboardInput();
  keyboard.attach(window);
  let game: Game | null = null;
  const hudRoot = requireElement<HTMLElement>('#hud');
  const names: [string, string] = [
    getFighterDef(fighterIds[0]).name,
    getFighterDef(fighterIds[1]).name,
  ];
  const hud = new Hud(hudRoot, names, () => game?.rematch());
  const screenKeys = new ScreenKeys(hudRoot, keyboard, KEY_LAYOUTS[0]);
  const eventLog: GameEvent[] = [];
  game = new Game({
    fighterIds,
    seed: FIRST_MATCH_SEED,
    difficulty: 'mla',
    view,
    hud: {
      update: (state) => {
        const model = hud.update(state);
        const mine = model.fighters[0];
        screenKeys.update(state.phase !== 'matchEnd', {
          special: mine.specialReady,
          super: mine.superReady,
        });
      },
      consume: (events, state) => {
        hud.consume(events, state);
        if (import.meta.env.DEV) eventLog.push(...events);
      },
    },
    readHeld: () => keyboard.read(),
  });
  if (import.meta.env.DEV) exposeDevHooks(game, view, eventLog);
  game.start();
}

/** Starts the game at the fighter pick. */
function boot(): void {
  showFighterPick(requireElement<HTMLElement>('#hud'), startMatch);
}

boot();
