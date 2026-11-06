import { describe, expect, it } from 'vitest';
import { Game, type MatchSetup } from '../../src/app/game';
import { INTRO_TICKS, MAX_STEPS_PER_FRAME } from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import type { GameEvent } from '../../src/core/types';

const SETUP: MatchSetup = {
  mode: 'ai',
  fighterIds: ['mody', 'cyber'],
  defs: [getFighterDef('mody'), getFighterDef('cyber')],
  difficulty: 'mla',
  seed: 42,
  arena: 'rallyGround',
};
const ONE_STEP_MS = 17;
const FULL_FRAME_MS = 84;

/** A game whose audio sink and view sink both record the events they receive. */
function rig() {
  const audioBatches: GameEvent[][] = [];
  const viewBatches: GameEvent[][] = [];
  const log = { stops: 0 };
  const game = new Game({
    frames: { request: () => 1, cancel: () => undefined },
    createSession: () => ({
      view: { consume: (events) => viewBatches.push([...events]), sync: () => undefined },
      hud: { update: () => undefined, consume: () => undefined },
      readHeld: () => new Set<string>(),
      dispose: () => undefined,
    }),
    onMatchEnd: () => undefined,
    audio: {
      consume: (events) => audioBatches.push([...events]),
      stop: () => {
        log.stops += 1;
      },
    },
  });
  return { game, audioBatches, viewBatches, log };
}

describe('Game audio', () => {
  it('hands audio exactly the events each step hands the view, once per step', () => {
    const { game, audioBatches, viewBatches } = rig();
    game.start(SETUP);
    for (let i = 0; i < INTRO_TICKS + MAX_STEPS_PER_FRAME; i++) game.advance(FULL_FRAME_MS);
    expect(audioBatches).toEqual(viewBatches);
    const roundStarts = audioBatches.flat().filter((event) => event.type === 'roundStart');
    expect(roundStarts).toHaveLength(1);
  });

  it('stops audio tails when the match stops, and not before', () => {
    const { game, log } = rig();
    game.start(SETUP);
    game.advance(ONE_STEP_MS);
    expect(log.stops).toBe(0);
    game.stop();
    expect(log.stops).toBe(1);
    game.stop();
    expect(log.stops).toBe(1);
  });
});
