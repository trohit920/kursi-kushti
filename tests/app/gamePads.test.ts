import { describe, expect, it } from 'vitest';
import { Game, type MatchSession, type MatchSetup } from '../../src/app/game';
import { INTRO_TICKS, MAX_STEPS_PER_FRAME } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { type InputFrame, NO_INPUT } from '../../src/core/types';

const SEED = 42;
const ONE_STEP_MS = 17;
const FRAMES_AFTER_INTRO = INTRO_TICKS + MAX_STEPS_PER_FRAME;

const BASE: Omit<MatchSetup, 'mode' | 'difficulty'> = {
  fighterIds: ['mody', 'cyber'],
  defs: [getFighterDef('mody'), getFighterDef('cyber')],
  seed: SEED,
  arena: 'rallyGround',
};
const HOTSEAT: MatchSetup = { ...BASE, mode: 'hotseat', difficulty: null };
const VERSUS_AI: MatchSetup = { ...BASE, mode: 'ai', difficulty: 'mla' };

/** Builds a game whose session reports the given pad frames and counts how often they are read. */
function gameWithPads(
  pads: readonly [InputFrame, InputFrame] | null,
  held: ReadonlySet<string> = new Set(),
) {
  const reads = { count: 0 };
  const session: MatchSession = {
    view: { consume: () => undefined, sync: () => undefined },
    hud: { update: () => undefined, consume: () => undefined },
    readHeld: () => held,
    readPads: () => {
      reads.count += 1;
      return pads;
    },
    dispose: () => undefined,
  };
  const game = new Game({
    frames: { request: () => 1, cancel: () => undefined },
    createSession: () => session,
    onMatchEnd: () => undefined,
  });
  return { game, reads };
}

function runPastIntro(game: Game): void {
  for (let i = 0; i < FRAMES_AFTER_INTRO; i++) game.advance(ONE_STEP_MS);
}

describe('Game with gamepads', () => {
  it('walks player 1 from the first pad merged with the keyboard', () => {
    const { game } = gameWithPads([{ ...NO_INPUT, right: true }, NO_INPUT]);
    game.start(VERSUS_AI);
    const startX = game.getState().fighters[0].x;
    runPastIntro(game);
    expect(game.getState().fighters[0].x).toBeGreaterThan(startX);
  });

  it('merges a pad with held keys, so both devices can drive player 1', () => {
    const pad = gameWithPads([{ ...NO_INPUT, right: true }, NO_INPUT], new Set(['KeyD']));
    pad.game.start(VERSUS_AI);
    const keyboardOnly = gameWithPads([NO_INPUT, NO_INPUT], new Set(['KeyD']));
    keyboardOnly.game.start(VERSUS_AI);
    runPastIntro(pad.game);
    runPastIntro(keyboardOnly.game);
    expect(pad.game.getState().fighters[0].x).toBe(keyboardOnly.game.getState().fighters[0].x);
  });

  it('drives player 2 from the second pad in hotseat', () => {
    const { game } = gameWithPads([NO_INPUT, { ...NO_INPUT, left: true }]);
    game.start(HOTSEAT);
    const startX = game.getState().fighters[1].x;
    runPastIntro(game);
    expect(game.getState().fighters[1].x).toBeLessThan(startX);
  });

  it('ignores the second pad against the AI, where player 2 is the AI', () => {
    const withPad = gameWithPads([NO_INPUT, { ...NO_INPUT, up: true, jump: true, punch: true }]);
    withPad.game.start(VERSUS_AI);
    const without = gameWithPads([NO_INPUT, NO_INPUT]);
    without.game.start(VERSUS_AI);
    runPastIntro(withPad.game);
    runPastIntro(without.game);
    expect(withPad.game.getState()).toEqual(without.game.getState());
  });

  it('reads the pads once per frame, however many steps the frame runs', () => {
    const { game, reads } = gameWithPads([NO_INPUT, NO_INPUT]);
    game.start(VERSUS_AI);
    game.advance(ONE_STEP_MS * MAX_STEPS_PER_FRAME);
    expect(reads.count).toBe(1);
  });

  it('plays on the keyboard alone when the session reports no pad', () => {
    const { game } = gameWithPads(null, new Set(['KeyD']));
    game.start(VERSUS_AI);
    const startX = game.getState().fighters[0].x;
    runPastIntro(game);
    expect(game.getState().fighters[0].x).toBeGreaterThan(startX);
  });

  it('plays without pads when the session has none', () => {
    const game = new Game({
      frames: { request: () => 1, cancel: () => undefined },
      createSession: () => ({
        view: { consume: () => undefined, sync: () => undefined },
        hud: { update: () => undefined, consume: () => undefined },
        readHeld: () => new Set(['KeyD']),
        dispose: () => undefined,
      }),
      onMatchEnd: () => undefined,
    });
    game.start(VERSUS_AI);
    const startX = game.getState().fighters[0].x;
    runPastIntro(game);
    expect(game.getState().fighters[0].x).toBeGreaterThan(startX);
  });
});
