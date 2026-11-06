/**
 * Entry point: wires the keyboard, view, HUD and game together and starts a match against the AI.
 * If WebGL is unavailable it shows a plain message rather than a blank page.
 */

import './ui/styles.css';
import type { WebGLRenderer } from 'three';
import { Game } from './app/game';
import { getFighterDef } from './core/data/fighters';
import type { MatchState } from './core/types';
import { KEY_LAYOUTS, KeyboardInput } from './input/keyboard';
import { MatchView, WebGlUnavailableError } from './render/matchView';
import { Hud } from './ui/hud';
import { ScreenKeys } from './ui/screenKeys';

const FIGHTER_IDS: [string, string] = ['bhashan', 'dashboard'];
const FIGHTER_NAMES: readonly [string, string] = [
  getFighterDef(FIGHTER_IDS[0]).name,
  getFighterDef(FIGHTER_IDS[1]).name,
];
const FIRST_MATCH_SEED = 42;
const WEBGL_MESSAGE =
  'Neta Brawls needs WebGL. Please enable hardware acceleration or try another browser.';

declare global {
  interface Window {
    /** Dev-only hook for browser checks. */
    __neta?: { getState(): MatchState; renderer: WebGLRenderer };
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
function createViewOrExplain(): MatchView | null {
  try {
    return new MatchView(requireElement<HTMLCanvasElement>('#stage'), [
      getFighterDef(FIGHTER_IDS[0]).visual,
      getFighterDef(FIGHTER_IDS[1]).visual,
    ]);
  } catch (error) {
    if (!(error instanceof WebGlUnavailableError)) throw error;
    showWebGlMessage();
    return null;
  }
}

/** Starts the game. */
function boot(): void {
  const view = createViewOrExplain();
  if (view === null) return;
  const keyboard = new KeyboardInput();
  keyboard.attach(window);
  let game: Game | null = null;
  const hudRoot = requireElement<HTMLElement>('#hud');
  const hud = new Hud(hudRoot, FIGHTER_NAMES, () => game?.rematch());
  const screenKeys = new ScreenKeys(hudRoot, keyboard, KEY_LAYOUTS[0]);
  game = new Game({
    fighterIds: FIGHTER_IDS,
    seed: FIRST_MATCH_SEED,
    difficulty: 'mla',
    view,
    hud: {
      update: (state) => {
        hud.update(state);
        screenKeys.update(state.phase !== 'matchEnd');
      },
    },
    readHeld: () => keyboard.read(),
  });
  if (import.meta.env.DEV) {
    const running = game;
    window.__neta = { getState: () => running.getState(), renderer: view.renderer };
  }
  game.start();
}

boot();
