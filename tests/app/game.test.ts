import { describe, expect, it } from 'vitest';
import { Game } from '../../src/app/game';
import { INTRO_TICKS, MAX_STEPS_PER_FRAME, MS_PER_SECOND } from '../../src/core/constants';
import type { GameEvent, MatchState } from '../../src/core/types';

const SEED = 42;
/** Frame time that yields exactly one step. */
const ONE_STEP_MS = 17;
/** Frame time that yields exactly MAX_STEPS_PER_FRAME steps with this test's carry. */
const FULL_FRAME_MS = 84;

/** Builds a game wired to recording sinks, with the given keys held. */
function recordingGame(held: ReadonlySet<string> = new Set()) {
  const events: GameEvent[] = [];
  const synced: Array<{ state: MatchState; alpha: number }> = [];
  const hudStates: MatchState[] = [];
  const hudEvents: GameEvent[] = [];
  const game = new Game({
    fighterIds: ['bhashan', 'dashboard'],
    seed: SEED,
    difficulty: 'mla',
    view: {
      consume: (batch) => events.push(...batch),
      sync: (state, alpha) => synced.push({ state, alpha }),
    },
    hud: {
      update: (state) => hudStates.push(state),
      consume: (batch) => hudEvents.push(...batch),
    },
    readHeld: () => held,
  });
  return { game, events, synced, hudStates, hudEvents };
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

  it('starts a fresh match on rematch, with a new seed', () => {
    const { game } = recordingGame();
    for (let i = 0; i < INTRO_TICKS; i++) game.advance(ONE_STEP_MS);
    const firstSeed = game.getState().seed;
    game.rematch();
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
