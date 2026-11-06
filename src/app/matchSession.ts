/**
 * Builds the page and GPU resources of one match, and takes them all down again: a fresh canvas and
 * view, the keyboard listeners, the gamepad reader, the HUD and, against the AI, the on-screen keys.
 * Hotseat has no on-screen keys, as they would suit only one of the two players (ruling R22). The
 * pause button sits under the timer in both modes.
 */

import type { GameEvent } from '../core/types';
import { KEY_LAYOUTS, KeyboardInput } from '../input/keyboard';
import { PadInput } from '../input/padInput';
import { MatchView } from '../render/matchView';
import { Hud } from '../ui/hud';
import { buildPauseButton } from '../ui/pauseButton';
import { ScreenKeys } from '../ui/screenKeys';
import { touchMode } from '../ui/touchMode';
import type { MatchSession, MatchSetup } from './game';

const STAGE_ID = 'stage';

/** A match session, with its view and event log open to the dev-only hooks. */
export interface LiveSession extends MatchSession {
  matchView: MatchView;
  eventLog: GameEvent[];
}

/** Builds a session; hudRoot holds the HUD and the canvas goes in just before it. */
export function createMatchSession(
  setup: MatchSetup,
  hudRoot: HTMLElement,
  onPause: () => void,
): LiveSession {
  const canvas = document.createElement('canvas');
  canvas.id = STAGE_ID;
  hudRoot.before(canvas);
  const visuals = [setup.defs[0].visual, setup.defs[1].visual] as const;
  let matchView: MatchView;
  try {
    matchView = new MatchView(canvas, visuals, setup.arena, setup.mode === 'ai', () =>
      touchMode().isTouch(),
    );
  } catch (error) {
    canvas.remove();
    throw error;
  }
  const keyboard = new KeyboardInput();
  keyboard.attach(window);
  const isAi = setup.mode === 'ai';
  const pads = new PadInput(isAi);
  const stopWatchingTouch = touchMode().onChange(() => matchView.relayout());
  const names = [setup.defs[0].name, setup.defs[1].name] as const;
  const pauseButton = buildPauseButton(onPause);
  const hud = new Hud(hudRoot, names, isAi, setup.introLabel ?? null, pauseButton);
  const screenKeys = isAi ? new ScreenKeys(hudRoot, keyboard, KEY_LAYOUTS[0]) : null;
  const eventLog: GameEvent[] = [];
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;
  return {
    matchView,
    eventLog,
    view: matchView,
    hud: {
      update: (state, elapsedMs) => {
        const mine = hud.update(state, elapsedMs).fighters[0];
        screenKeys?.update(state.phase !== 'matchEnd', {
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
    readPads: () => pads.poll(),
    releaseInput: () => {
      clearTimeout(resumeTimer);
      keyboard.setSuspended(true);
      pads.rearm();
    },
    resumeInput: () => {
      // Deferred a turn: the key that chose Resume is still being delivered to this keyboard.
      resumeTimer = setTimeout(() => keyboard.setSuspended(false), 0);
    },
    dispose: () => {
      clearTimeout(resumeTimer);
      stopWatchingTouch();
      keyboard.dispose();
      screenKeys?.dispose();
      hud.dispose();
      pauseButton.remove();
      matchView.dispose();
      canvas.remove();
    },
  };
}
