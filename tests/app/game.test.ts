import { describe, expect, it } from 'vitest';
import { Game, type MatchSetup, MissingDifficultyError } from '../../src/app/game';
import { INTRO_TICKS, MAX_STEPS_PER_FRAME, MS_PER_SECOND } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import type { GameEvent, MatchState } from '../../src/core/types';

const SEED = 42;
/** Frame time that yields exactly one step. */
const ONE_STEP_MS = 17;
/** Frame time that yields exactly MAX_STEPS_PER_FRAME steps with this test's carry. */
const FULL_FRAME_MS = 84;
/** A first frame long enough to lose the whole intro's opening if it counted. */
const SLOW_FIRST_FRAME_MS = 600;

const AI_SETUP: MatchSetup = {
  mode: 'ai',
  fighterIds: ['mody', 'cyber'],
  defs: [getFighterDef('mody'), getFighterDef('cyber')],
  difficulty: 'mla',
  seed: SEED,
  arena: 'rallyGround',
};
const HOTSEAT_SETUP: MatchSetup = {
  mode: 'hotseat',
  fighterIds: ['mody', 'cyber'],
  defs: [getFighterDef('mody'), getFighterDef('cyber')],
  difficulty: null,
  seed: SEED,
  arena: 'rallyGround',
};

/** Builds a stopped game wired to recording sinks and a frame scheduler the test drives by hand. */
function recordingRig(
  held: ReadonlySet<string> = new Set(),
  onEnd: (game: Game) => void = () => undefined,
) {
  const events: GameEvent[] = [];
  const synced: Array<{ state: MatchState; alpha: number }> = [];
  const hudStates: MatchState[] = [];
  const hudEvents: GameEvent[] = [];
  const pending = new Map<number, (nowMs: number) => void>();
  const ended: Array<{ state: MatchState; setup: MatchSetup }> = [];
  const log = { sessionsCreated: 0, sessionsDisposed: 0 };
  let nextHandle = 1;
  const game: Game = new Game({
    frames: {
      request: (callback) => {
        const handle = nextHandle++;
        pending.set(handle, callback);
        return handle;
      },
      cancel: (handle) => pending.delete(handle),
    },
    createSession: () => {
      log.sessionsCreated += 1;
      return {
        view: {
          consume: (batch) => events.push(...batch),
          sync: (state, alpha) => synced.push({ state, alpha }),
        },
        hud: {
          update: (state) => hudStates.push(state),
          consume: (batch) => hudEvents.push(...batch),
        },
        readHeld: () => held,
        dispose: () => {
          log.sessionsDisposed += 1;
        },
      };
    },
    onMatchEnd: (state, setup) => {
      ended.push({ state, setup });
      onEnd(game);
    },
  });
  /** Runs every pending frame callback once, as the browser would. */
  const runFrames = (nowMs: number): void => {
    const due = [...pending.values()];
    pending.clear();
    for (const callback of due) callback(nowMs);
  };
  return { game, events, synced, hudStates, hudEvents, pending, ended, log, runFrames };
}

/** A rig with a match already started. */
function recordingGame(held: ReadonlySet<string> = new Set(), setup: MatchSetup = AI_SETUP) {
  const rig = recordingRig(held);
  rig.game.start(setup);
  return rig;
}

describe('Game', () => {
  it('processes events from every step of a frame, not only the last', () => {
    const { game, events } = recordingGame();
    game.advance(ONE_STEP_MS);
    while (game.getState().tick + MAX_STEPS_PER_FRAME <= INTRO_TICKS) game.advance(FULL_FRAME_MS);
    // Tick INTRO_TICKS carries roundStart, and the next frame's last step is a later tick.
    expect(game.getState().tick).toBeLessThan(INTRO_TICKS);
    game.advance(FULL_FRAME_MS);
    expect(game.getState().tick).toBeGreaterThan(INTRO_TICKS);
    expect(game.getState().events).not.toContainEqual({ type: 'roundStart' });
    expect(events).toContainEqual({ type: 'roundStart' });
  });

  it('syncs the view and HUD each frame with alpha in 0..1', () => {
    const { game, synced, hudStates } = recordingGame();
    game.advance(ONE_STEP_MS);
    const last = synced.at(-1);
    expect(last?.alpha).toBeGreaterThanOrEqual(0);
    expect(last?.alpha).toBeLessThan(1);
    expect(last?.state).toBe(game.getState());
    expect(hudStates.at(-1)).toBe(game.getState());
  });

  it('applies held keys to player 1', () => {
    const { game } = recordingGame(new Set(['KeyD']));
    const startX = game.getState().fighters[0].x;
    for (let i = 0; i < INTRO_TICKS + MAX_STEPS_PER_FRAME; i++) game.advance(ONE_STEP_MS);
    expect(game.getState().fighters[0].x).toBeGreaterThan(startX);
  });

  it('reaches the same state for the same seed and inputs', () => {
    const first = recordingGame();
    const second = recordingGame();
    for (let i = 0; i < INTRO_TICKS * 2; i++) {
      first.game.advance(ONE_STEP_MS);
      second.game.advance(ONE_STEP_MS);
    }
    expect(first.game.getState()).toEqual(second.game.getState());
  });

  it('drives player 2 from the AI once the fight starts', () => {
    const { game } = recordingGame();
    const startX = game.getState().fighters[1].x;
    for (let i = 0; i < INTRO_TICKS * 2; i++) game.advance(ONE_STEP_MS);
    expect(game.getState().fighters[1].x).not.toBe(startX);
  });

  it('starts a fresh match after a stop, with the new seed', () => {
    const { game } = recordingGame();
    for (let i = 0; i < INTRO_TICKS; i++) game.advance(ONE_STEP_MS);
    const firstSeed = game.getState().seed;
    game.stop();
    game.start({ ...AI_SETUP, seed: SEED + 1 });
    const state = game.getState();
    expect(state.tick).toBe(0);
    expect(state.phase).toBe('intro');
    expect(state.seed).not.toBe(firstSeed);
  });

  it('runs no more steps than the clock cap on a stalled frame', () => {
    const { game } = recordingGame();
    game.advance(MS_PER_SECOND);
    expect(game.getState().tick).toBe(MAX_STEPS_PER_FRAME);
  });

  it('hands the HUD the same events as the view, step by step', () => {
    const { game, events, hudEvents } = recordingGame();
    game.advance(ONE_STEP_MS);
    for (let i = 0; i < INTRO_TICKS + 2; i++) game.advance(ONE_STEP_MS);
    expect(events).toContainEqual({ type: 'roundStart' });
    expect(hudEvents).toEqual(events);
  });
});

describe('Game lifecycle', () => {
  it('ignores a second start, so only one loop and one session ever run', () => {
    const { game, pending, log } = recordingGame();
    const state = game.getState();
    game.start({ ...AI_SETUP, seed: SEED + 1 });
    expect(pending.size).toBe(1);
    expect(log.sessionsCreated).toBe(1);
    expect(game.getState()).toBe(state);
  });

  it('keeps exactly one frame pending while running', () => {
    const { pending, runFrames } = recordingGame();
    for (let i = 0; i < 5; i++) {
      runFrames(i * ONE_STEP_MS);
      expect(pending.size).toBe(1);
    }
  });

  it('cancels the frame and disposes the session on stop, once', () => {
    const { game, pending, log } = recordingGame();
    game.stop();
    game.stop();
    expect(pending.size).toBe(0);
    expect(log.sessionsDisposed).toBe(1);
    expect(game.isRunning()).toBe(false);
  });

  it('can run again after stopping, with one session each time', () => {
    const { game, pending, log } = recordingGame();
    for (let i = 0; i < 3; i++) {
      game.stop();
      game.start(AI_SETUP);
      expect(pending.size).toBe(1);
    }
    expect(log.sessionsCreated).toBe(4);
    expect(log.sessionsDisposed).toBe(3);
  });

  it('refuses a versus-AI setup with no difficulty', () => {
    const { game } = recordingRig();
    expect(() => game.start({ ...AI_SETUP, difficulty: null })).toThrow(MissingDifficultyError);
    expect(game.isRunning()).toBe(false);
  });
});

describe('Game match end', () => {
  it('reports the end of a match exactly once', () => {
    const { game, ended } = recordingGame();
    game.debugReplaceState({ ...game.getState(), phase: 'matchEnd', winner: 0 });
    game.advance(ONE_STEP_MS);
    game.advance(ONE_STEP_MS);
    game.advance(ONE_STEP_MS);
    expect(ended).toHaveLength(1);
    expect(ended[0]?.state.winner).toBe(0);
    expect(ended[0]?.setup).toEqual(AI_SETUP);
  });

  it.each(['lastman', 'nomans', 'tlc'] as const)(
    'reports a %s match that ends by play exactly once',
    (rules) => {
      const { game, ended } = recordingGame();
      game.stop();
      game.start({ ...AI_SETUP, rules });
      const state = game.getState();
      game.debugReplaceState({ ...state, phase: 'fight', roundTicksLeft: 2 });
      for (let i = 0; i < 400; i++) game.advance(ONE_STEP_MS);
      expect(ended).toHaveLength(1);
      expect(ended[0]?.state.phase).toBe('matchEnd');
      expect(ended[0]?.setup.rules).toBe(rules);
    },
  );

  it('reports the next match after a restart', () => {
    const { game, ended } = recordingGame();
    game.debugReplaceState({ ...game.getState(), phase: 'matchEnd' });
    game.advance(ONE_STEP_MS);
    game.stop();
    game.start(AI_SETUP);
    game.debugReplaceState({ ...game.getState(), phase: 'matchEnd' });
    game.advance(ONE_STEP_MS);
    expect(ended).toHaveLength(2);
  });

  it('schedules no further frame when the end handler stops the game', () => {
    const { game, pending, runFrames, log } = recordingRigStoppingOnEnd();
    game.start(AI_SETUP);
    game.debugReplaceState({ ...game.getState(), phase: 'matchEnd' });
    runFrames(0);
    expect(pending.size).toBe(0);
    expect(game.isRunning()).toBe(false);
    expect(log.sessionsDisposed).toBe(1);
  });
});

/** A rig whose match-end handler stops the game, as the results flow does. */
function recordingRigStoppingOnEnd() {
  return recordingRig(new Set(), (game) => game.stop());
}

describe('Game hotseat', () => {
  it('reads player 2 from the second key layout', () => {
    const { game } = recordingGame(new Set(['ArrowLeft']), HOTSEAT_SETUP);
    const startX = game.getState().fighters[1].x;
    for (let i = 0; i < INTRO_TICKS + MAX_STEPS_PER_FRAME; i++) game.advance(ONE_STEP_MS);
    expect(game.getState().fighters[1].x).toBeLessThan(startX);
  });

  it('keeps each player to their own keys', () => {
    const { game } = recordingGame(new Set(['KeyD']), HOTSEAT_SETUP);
    const [firstStart, secondStart] = game.getState().fighters.map((fighter) => fighter.x);
    for (let i = 0; i < INTRO_TICKS + MAX_STEPS_PER_FRAME; i++) game.advance(ONE_STEP_MS);
    expect(game.getState().fighters[0].x).toBeGreaterThan(firstStart ?? 0);
    expect(game.getState().fighters[1].x).toBe(secondStart);
  });

  it('leaves player 2 standing still with no keys, because no AI runs', () => {
    const { game } = recordingGame(new Set(), HOTSEAT_SETUP);
    const startX = game.getState().fighters[1].x;
    for (let i = 0; i < INTRO_TICKS * 2; i++) game.advance(ONE_STEP_MS);
    expect(game.getState().fighters[1].x).toBe(startX);
  });

  it('does not let player 2 keys steer the AI', () => {
    const quiet = recordingGame(new Set());
    const pressed = recordingGame(new Set(['ArrowRight']));
    for (let i = 0; i < INTRO_TICKS * 2; i++) {
      quiet.game.advance(ONE_STEP_MS);
      pressed.game.advance(ONE_STEP_MS);
    }
    expect(pressed.game.getState()).toEqual(quiet.game.getState());
  });

  it('does not count a slow first frame as match time, so the intro loses nothing', () => {
    const { game, runFrames } = recordingGame();
    const startTick = game.getState().tick;
    runFrames(0);
    runFrames(SLOW_FIRST_FRAME_MS);
    expect(game.getState().tick).toBe(startTick);
    runFrames(SLOW_FIRST_FRAME_MS + ONE_STEP_MS);
    expect(game.getState().tick).toBe(startTick + 1);
  });

  it('caps a stall later in the match rather than jumping over it', () => {
    const { game, runFrames } = recordingGame();
    const startTick = game.getState().tick;
    runFrames(0);
    runFrames(ONE_STEP_MS);
    runFrames(ONE_STEP_MS + SLOW_FIRST_FRAME_MS);
    expect(game.getState().tick).toBe(startTick + 1 + MAX_STEPS_PER_FRAME);
  });
});
