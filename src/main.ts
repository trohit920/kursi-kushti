/**
 * Entry point: loads the styles and hands the page to the app flow, which starts at the title. If
 * WebGL is unavailable it shows a plain message rather than a blank page. Browser checks get a small
 * hook in development builds only.
 */

import './app/polyfills';
import './ui/styles.css';
import './ui/hudCombat.css';
import './ui/screens.css';
import './ui/screensPost.css';
import './ui/select.css';
import './ui/creator.css';
import './ui/matchTypes.css';
import './ui/pause.css';
import './ui/touch.css';
import './ui/loading.css';
import './ui/phone.css';
import './ui/phoneTall.css';
import './ui/duoKeys.css';
import type { WebGLRenderer } from 'three';
import { failureSentence } from './app/failure';
import { AppFlow } from './app/flow';
import { loadRuntime } from './app/lazyRuntime';
import { startWorker } from './app/registerSw';
import type { AudioManager } from './audio/audioManager';
import { provideFact, reportFailure, reportStage } from './bootReport';
import type { ArenaId } from './core/matchTypes';
import type { GameEvent, MatchState } from './core/types';
import type { SeenPoint } from './render/cameraFraming';
import type { ShakeOffset } from './render/fx';
import type { QualityTier } from './render/quality';
import {
  activeQualityTier,
  setActiveQuality,
  startQualityFromDevice,
} from './render/qualitySetting';
import { startViewportWatch } from './render/viewportWatch';
import { WebGlUnavailableError } from './render/webglError';
import { DISCLAIMER } from './ui/copy';

/** Set in the environment of a measuring build only, to reach the check hooks in a production bundle. */
const HOOKS_ON = '1';
const WEBGL_MESSAGE =
  'Kursi Kushti needs WebGL 2: Safari on iOS 15 or later, or Chrome, Firefox or Edge from 2021 or later, with hardware acceleration on.';

declare global {
  interface Window {
    /** Dev-only hook for browser checks. */
    __neta?: {
      /** The running match's state, or null between matches. */
      getState(): MatchState | null;
      /** The page's one renderer, once the 3D half has loaded. */
      renderer(): WebGLRenderer | null;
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
      /** Asks for these fighters' 3D models, as the pre-match screen does; true for each that arrived. */
      loadModels(fighterIds: readonly string[]): Promise<boolean[]>;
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
  if (document.body.classList.contains('no-webgl')) return;
  document.body.classList.add('no-webgl');
  const message = document.createElement('p');
  message.className = 'webgl-error';
  message.setAttribute('role', 'alert');
  message.textContent = WEBGL_MESSAGE;
  document.body.append(message);
  reportFailure('webgl', new WebGlUnavailableError(), WEBGL_MESSAGE);
}

/** Exposes the hooks used by browser checks; a normal production build never calls this. */
function exposeDevHooks(flow: AppFlow): void {
  window.__neta = {
    getState: () => (flow.game.isRunning() ? flow.game.getState() : null),
    renderer: () => flow.pageRenderer(),
    eventLog: () => flow.liveSession()?.eventLog ?? [],
    shake: () => flow.liveSession()?.matchView.shakeOffset() ?? null,
    feetOnScreen: () => flow.liveSession()?.matchView.debugFeetOnScreen() ?? [],
    setState: (state) => flow.game.debugReplaceState(state),
    audio: () => flow.audio,
    quality: activeQualityTier,
    silhouettes: (enabled) => flow.liveSession()?.matchView.debugSilhouettes(enabled),
    setQuality: setActiveQuality,
    startIn: (arena, fighterIds) => flow.debugStartIn(arena, fighterIds),
    loadModels: async (fighterIds) => {
      const runtime = await loadRuntime();
      runtime.requestAvatars(fighterIds);
      const assets = await Promise.all(fighterIds.map((id) => runtime.pendingAvatar(id)));
      return assets.map((asset) => asset !== null);
    },
  };
}

/** Starts the game at the title. */
function startGame(): void {
  requireElement<HTMLElement>('#disclaimer').textContent = DISCLAIMER;
  startViewportWatch();
  startQualityFromDevice();
  provideFact('Quality', activeQualityTier);
  const flow = new AppFlow({
    screens: requireElement<HTMLElement>('#screens'),
    hud: requireElement<HTMLElement>('#hud'),
    onWebGlLost: showWebGlMessage,
  });
  if (import.meta.env.DEV || import.meta.env.VITE_NETA_HOOKS === HOOKS_ON) exposeDevHooks(flow);
  flow.boot();
}

/** Starts the game, or puts why it could not on the screen. */
function boot(): void {
  reportStage('game code running');
  try {
    startGame();
    reportStage('title up');
    startWorker();
  } catch (error) {
    reportFailure('boot', error, failureSentence('boot', error));
  }
}

boot();
