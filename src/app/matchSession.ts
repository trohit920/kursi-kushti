/**
 * Builds the page and GPU resources of one match, and takes them all down again. Getting the view ready
 * can take a moment and happens first, with the canvas left to whichever screen has it; the canvas, HUD, the keyboard listeners, the
 * gamepad reader and the on-screen keys open only when the match really starts, so no input is taken
 * early. Against the AI one set of keys shows; in 2 Players each player has a set on touch, left and right,
 * so nobody needs a keyboard or a pad, though both still work. The pause button sits under the timer.
 */

import type { GameEvent } from '../core/types';
import { KEY_LAYOUTS, KeyboardInput } from '../input/keyboard';
import { PadInput } from '../input/padInput';
import { prepareMatchView } from '../render/matchPreparation';
import type { MatchView } from '../render/matchView';
import { noteFrameTime } from '../render/qualitySetting';
import { type RendererHost, rendererHost } from '../render/rendererHost';
import { DuoKeys } from '../ui/duoKeys';
import { Hud } from '../ui/hud';
import { buildPauseButton } from '../ui/pauseButton';
import { type ReadyKeys, ScreenKeys } from '../ui/screenKeys';
import { touchMode } from '../ui/touchMode';
import type { MatchSession, MatchSetup } from './game';

/** A match session, with its view and event log open to the dev-only hooks. */
export interface LiveSession extends MatchSession {
  matchView: MatchView;
  eventLog: GameEvent[];
}

/** A match view ready to go: open it to start, or let it go if the player has left. */
export interface PreparedMatch {
  open(): LiveSession;
  dispose(): void;
}

/** Opens the page side of a match around a view that is ready. */
function openSession(
  setup: MatchSetup,
  hudRoot: HTMLElement,
  onPause: () => void,
  host: RendererHost,
  matchView: MatchView,
): LiveSession {
  host.showForMatch(hudRoot, matchView.exposure());
  const keyboard = new KeyboardInput();
  keyboard.attach(window);
  const isAi = setup.mode === 'ai';
  const pads = new PadInput(isAi);
  const stopWatchingTouch = touchMode().onChange(() => matchView.relayout());
  const names = [setup.defs[0].name, setup.defs[1].name] as const;
  const pauseButton = buildPauseButton(onPause);
  const hud = new Hud(hudRoot, names, isAi, setup.introLabel ?? null, pauseButton);
  const screenKeys = isAi ? new ScreenKeys(hudRoot, keyboard, KEY_LAYOUTS[0]) : null;
  const duoKeys = isAi ? null : new DuoKeys(hudRoot, keyboard);
  const eventLog: GameEvent[] = [];
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;
  return {
    matchView,
    eventLog,
    view: matchView,
    hud: {
      update: (state, elapsedMs) => {
        noteFrameTime(elapsedMs ?? 0);
        const [first, second] = hud.update(state, elapsedMs).fighters;
        const visible = state.phase !== 'matchEnd';
        const ready = (fighter: typeof first): ReadyKeys => ({
          special: fighter.specialReady,
          super: fighter.superReady,
        });
        screenKeys?.update(visible, ready(first));
        duoKeys?.update(visible, [ready(first), ready(second)]);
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
      duoKeys?.dispose();
      hud.dispose();
      pauseButton.remove();
      matchView.dispose();
      host.withdraw();
    },
  };
}

/** Gets a match ready behind the scenes; hudRoot holds the HUD and the canvas goes in just before it. */
export async function prepareMatch(
  setup: MatchSetup,
  hudRoot: HTMLElement,
  onPause: () => void,
): Promise<PreparedMatch> {
  const host = rendererHost();
  const matchView = await prepareMatchView({
    host,
    visuals: [setup.defs[0].visual, setup.defs[1].visual],
    fighterIds: setup.fighterIds,
    arenaId: setup.arena,
    hasScreenKeys: setup.mode === 'ai',
    twoPlayerKeys: setup.mode === 'hotseat',
    isTouch: () => touchMode().isTouch(),
    rules: setup.rules ?? null,
  });
  await host.whenGpuSettled();
  return {
    open: () => openSession(setup, hudRoot, onPause, host, matchView),
    dispose: () => matchView.dispose(),
  };
}
