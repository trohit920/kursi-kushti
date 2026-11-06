/**
 * Entry point: loads the styles and hands the page to the app flow, which starts at the title. If
 * WebGL is unavailable it shows a plain message rather than a blank page. Browser checks get a small
 * hook in development builds only.
 */

import './ui/styles.css';
import './ui/hudCombat.css';
import './ui/screens.css';
import './ui/screensPost.css';
import './ui/select.css';
import './ui/creator.css';
import './ui/matchTypes.css';
import './ui/pause.css';
import './ui/touch.css';
import type { WebGLRenderer } from 'three';
import { AppFlow } from './app/flow';
import type { AudioManager } from './audio/audioManager';
import type { ArenaId } from './core/matchTypes';
import type { GameEvent, MatchState } from './core/types';
import type { SeenPoint } from './render/cameraFraming';
import type { ShakeOffset } from './render/fx';
import type { QualityTier } from './render/quality';
import { activeQualityTier, setActiveQuality } from './render/qualitySetting';
import { webGlAvailable } from './render/webgl';
import { DISCLAIMER } from './ui/copy';

const WEBGL_MESSAGE =
  'Neta Brawls needs WebGL. Please enable hardware acceleration or try another browser.';

declare global {
  interface Window {
    /** Dev-only hook for browser checks. */
    __neta?: {
      /** The running match's state, or null between matches. */
      getState(): MatchState | null;
      /** The running match's renderer, or null between matches. */
      renderer(): WebGLRenderer | null;
      /** The live menu stage's renderer, or null when there is none. */
      stageRenderer(): WebGLRenderer | null;
      /** Every event of every simulation step since the match began. */
      eventLog(): GameEvent[];
      /** Current camera shake offset in scene units. */
      shake(): ShakeOffset | null;
      /** Where each fighter's feet land on screen, from -1 to 1. */
      feetOnScreen(): SeenPoint[];
      /** Replaces the match state, to set up a situation quickly. */
      setState(state: MatchState): void;
      /** The sound system, to trigger and measure sounds. */
      audio(): AudioManager;
      /** The live quality tier. */
      quality(): QualityTier;
      /** Shows or hides the x-ray silhouettes, for pixel checks. */
      silhouettes(enabled: boolean): void;
      /** Forces a quality tier, overriding anything automatic. */
      setQuality(tier: QualityTier): void;
      /** Starts a match in any arena, including the ones whose match types are not open yet. */
      startIn(arena: ArenaId, fighterIds: [string, string]): void;
    };
  }
}

/** Raised when index.html lacks an element the game relies on. */
class MissingPageElementError extends Error {
  constructor(selector: string) {
    super(`Missing page element: ${selector}`);
    this.name = 'MissingPageElementError';
  }
}

/** Finds a required element of the page. */
function requireElement<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (node === null) throw new MissingPageElementError(selector);
  return node;
}

/** Replaces the game with the WebGL help message; the footer stays visible. */
function showWebGlMessage(): void {
  document.body.classList.add('no-webgl');
  const message = document.createElement('p');
  message.className = 'webgl-error';
  message.setAttribute('role', 'alert');
  message.textContent = WEBGL_MESSAGE;
  document.body.append(message);
}

/** Exposes the dev-only hooks used by browser checks; production builds never call this. */
function exposeDevHooks(flow: AppFlow): void {
  window.__neta = {
    getState: () => (flow.game.isRunning() ? flow.game.getState() : null),
    renderer: () => flow.liveSession()?.matchView.renderer ?? null,
    stageRenderer: () => flow.stageRenderer(),
    eventLog: () => flow.liveSession()?.eventLog ?? [],
    shake: () => flow.liveSession()?.matchView.shakeOffset() ?? null,
    feetOnScreen: () => flow.liveSession()?.matchView.debugFeetOnScreen() ?? [],
    setState: (state) => flow.game.debugReplaceState(state),
    audio: () => flow.audio,
    quality: activeQualityTier,
    silhouettes: (enabled) => flow.liveSession()?.matchView.debugSilhouettes(enabled),
    setQuality: setActiveQuality,
    startIn: (arena, fighterIds) => flow.debugStartIn(arena, fighterIds),
  };
}

/** Starts the game at the title, or explains why it cannot run. */
function boot(): void {
  requireElement<HTMLElement>('#disclaimer').textContent = DISCLAIMER;
  if (!webGlAvailable()) {
    showWebGlMessage();
    return;
  }
  const flow = new AppFlow({
    screens: requireElement<HTMLElement>('#screens'),
    hud: requireElement<HTMLElement>('#hud'),
    onWebGlLost: showWebGlMessage,
  });
  if (import.meta.env.DEV) exposeDevHooks(flow);
  flow.boot();
}

boot();
