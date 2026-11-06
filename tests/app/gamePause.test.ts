import { describe, expect, it } from 'vitest';
import { Game, type LoopPart, type MatchSetup } from '../../src/app/game';
import { INTRO_TICKS } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import type { MatchState } from '../../src/core/types';

const SETUP: MatchSetup = {
  mode: 'ai',
  fighterIds: ['mody', 'cyber'],
  defs: [getFighterDef('mody'), getFighterDef('cyber')],
  difficulty: 'mla',
  seed: 42,
  arena: 'rallyGround',
};
const FRAME_MS = 17;
/** A time far past anything a paused game saw, to prove a resume does not catch up on it. */
const MUCH_LATER_MS = 600_000;

interface Crash {
  part: LoopPart;
  cause: unknown;
}

/** A game with recording sinks, a hand-driven frame scheduler and switches for failures. */
function rig(failures: { sync?: boolean } = {}) {
  const pending = new Map<number, (nowMs: number) => void>();
  const log = {
    synced: 0,
    hudElapsed: [] as number[],
    disposed: 0,
    released: 0,
    resumed: 0,
    crashes: [] as Crash[],
  };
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
    createSession: () => ({
      view: {
        consume: () => undefined,
        sync: () => {
          if (failures.sync) throw new RangeError('lost context');
          log.synced += 1;
        },
      },
      hud: {
        update: (_state: MatchState, elapsedMs?: number) => {
          log.hudElapsed.push(elapsedMs ?? 0);
        },
        consume: () => undefined,
      },
      readHeld: () => new Set<string>(),
      releaseInput: () => {
        log.released += 1;
      },
      resumeInput: () => {
        log.resumed += 1;
      },
      dispose: () => {
        log.disposed += 1;
      },
    }),
    onMatchEnd: () => undefined,
    onCrash: (part, cause) => log.crashes.push({ part, cause }),
  });
  const runFrames = (nowMs: number): void => {
    const due = [...pending.values()];
    pending.clear();
    for (const callback of due) callback(nowMs);
  };
  return { game, pending, log, runFrames };
}

describe('Game pause', () => {
  it('cancels the pending frame and freezes the match', () => {
    const { game, pending, log, runFrames } = rig();
    game.start(SETUP);
    runFrames(0);
    runFrames(FRAME_MS);
    const frozenTick = game.getState().tick;
    const syncedBefore = log.synced;
    game.pause();
    expect(game.isPaused()).toBe(true);
    expect(pending.size).toBe(0);
    game.advance(FRAME_MS * INTRO_TICKS);
    expect(game.getState().tick).toBe(frozenTick);
    expect(log.synced).toBe(syncedBefore);
    expect(game.isRunning()).toBe(true);
  });

  it('lets go of held input when it pauses', () => {
    const { game, log } = rig();
    game.start(SETUP);
    game.pause();
    expect(log.released).toBe(1);
  });

  it('resumes with one frame pending and no jump over the time it was paused', () => {
    const { game, pending, runFrames } = rig();
    game.start(SETUP);
    runFrames(0);
    runFrames(FRAME_MS);
    const frozenTick = game.getState().tick;
    game.pause();
    game.resume();
    expect(game.isPaused()).toBe(false);
    expect(pending.size).toBe(1);
    runFrames(MUCH_LATER_MS);
    expect(game.getState().tick).toBe(frozenTick);
    runFrames(MUCH_LATER_MS + FRAME_MS);
    expect(game.getState().tick).toBeGreaterThan(frozenTick);
    expect(game.getState().tick).toBeLessThanOrEqual(frozenTick + 2);
  });

  it('tells the session to take input again on resume, once', () => {
    const { game, log } = rig();
    game.start(SETUP);
    game.pause();
    expect(log.resumed).toBe(0);
    game.resume();
    game.resume();
    expect(log.resumed).toBe(1);
  });

  it('ignores a second pause and a resume that was never paused', () => {
    const { game, pending, log } = rig();
    game.start(SETUP);
    game.resume();
    expect(pending.size).toBe(1);
    game.pause();
    game.pause();
    expect(log.released).toBe(1);
    game.resume();
    game.resume();
    expect(pending.size).toBe(1);
  });

  it('hands the HUD the real time of each frame, and nothing while paused', () => {
    const { game, log, runFrames } = rig();
    game.start(SETUP);
    runFrames(0);
    runFrames(FRAME_MS);
    expect(log.hudElapsed.slice(-2)).toEqual([0, FRAME_MS]);
    game.pause();
    const count = log.hudElapsed.length;
    game.advance(FRAME_MS);
    expect(log.hudElapsed).toHaveLength(count);
  });

  it('starts a new match unpaused, and a stop while paused leaves nothing pending', () => {
    const { game, pending } = rig();
    game.start(SETUP);
    game.pause();
    game.stop();
    expect(game.isPaused()).toBe(false);
    game.start(SETUP);
    expect(game.isPaused()).toBe(false);
    expect(pending.size).toBe(1);
  });
});

describe('Game failures', () => {
  it('stops the match and names the failing part when a frame throws', () => {
    const { game, pending, log, runFrames } = rig({ sync: true });
    game.start(SETUP);
    runFrames(0);
    expect(game.isRunning()).toBe(false);
    expect(pending.size).toBe(0);
    expect(log.disposed).toBe(1);
    expect(log.crashes).toHaveLength(1);
    expect(log.crashes[0]?.part).toBe('drawing');
    expect(log.crashes[0]?.cause).toBeInstanceOf(RangeError);
  });

  it('disposes the session when the match cannot be built', () => {
    const { game, pending, log } = rig();
    const broken = { ...SETUP, defs: [undefined, undefined] as unknown as MatchSetup['defs'] };
    expect(() => game.start(broken)).toThrow();
    expect(log.disposed).toBe(1);
    expect(game.isRunning()).toBe(false);
    expect(pending.size).toBe(0);
  });
});
