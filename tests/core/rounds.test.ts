import { describe, expect, it } from 'vitest';
import {
  INTRO_TICKS,
  MAX_HEALTH,
  MAX_ROUNDS,
  ROUND_END_TICKS,
  ROUND_TICKS,
  START_X,
} from '../../src/core/constants';
import { DIRECTION_SCALE } from '../../src/core/geometry';
import { createMatch, stepMatch } from '../../src/core/match';
import { launchKnockback } from '../../src/core/physics';
import { type InputFrame, type MatchState, NO_INPUT } from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const SEED = 42;
const RIGHT: InputFrame = { ...NO_INPUT, right: true };
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const ARBITRARY_TICKS = 5;
const HIGHER_HEALTH = 600;
const LOWER_HEALTH = 300;
const AIRBORNE_Y = 150;

const fresh = () => createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED });
const fighting = () => skipIntro(fresh());

/** Steps through one tick that ends the round with the given winner. */
function finishRoundWith(state: MatchState, winner: 0 | 1 | null): MatchState {
  const next = structuredClone(state);
  if (winner === 0) next.fighters[1].health = 0;
  else if (winner === 1) next.fighters[0].health = 0;
  else next.roundTicksLeft = 1;
  return stepMatch(next, IDLE);
}

/** Plays out the round-end pause and the following intro so the next fight begins. */
function toNextFight(state: MatchState): MatchState {
  return skipIntro(run(state, IDLE, ROUND_END_TICKS));
}

describe('intro', () => {
  it('starts in intro with a full timer', () => {
    const state = fresh();
    expect(state.phase).toBe('intro');
    expect(state.roundTicksLeft).toBe(ROUND_TICKS);
  });

  it('ignores inputs and does not count down until the fight starts', () => {
    const state = run(fresh(), [RIGHT, RIGHT], INTRO_TICKS - 1);
    expect(state.phase).toBe('intro');
    expect(state.fighters[0].x).toBe(START_X[0]);
    expect(state.roundTicksLeft).toBe(ROUND_TICKS);
    const started = stepMatch(state, IDLE);
    expect(started.phase).toBe('fight');
    expect(started.events).toEqual([{ type: 'roundStart' }]);
    expect(stepMatch(started, IDLE).roundTicksLeft).toBe(ROUND_TICKS - 1);
  });
});

describe('knockout', () => {
  it('ends the round, marks the KO and awards the winner a point', () => {
    const state = finishRoundWith(fighting(), 0);
    expect(state.phase).toBe('roundEnd');
    expect(state.fighters[1].action).toBe('ko');
    expect(state.roundWins).toEqual([1, 0]);
    expect(state.events).toContainEqual({ type: 'ko', fighter: 1 });
    expect(state.events).toContainEqual({ type: 'roundEnd', winner: 0 });
  });

  it('treats a double KO on one tick as a draw with no point', () => {
    const start = fighting();
    start.fighters[0].health = 0;
    start.fighters[1].health = 0;
    const state = stepMatch(start, IDLE);
    expect(state.roundWins).toEqual([0, 0]);
    expect(state.events).toContainEqual({ type: 'roundEnd', winner: null });
  });
});

describe('timeout', () => {
  it('gives the round to the fighter with the higher health share', () => {
    const start = fighting();
    start.fighters[0].health = LOWER_HEALTH;
    start.fighters[1].health = HIGHER_HEALTH;
    const state = finishRoundWith(start, null);
    expect(state.roundWins).toEqual([0, 1]);
  });

  it('compares shares of maxHealth, not raw health', () => {
    const start = fighting();
    start.fighters[0].maxHealth = MAX_HEALTH * 2;
    start.fighters[0].health = MAX_HEALTH;
    start.fighters[1].health = MAX_HEALTH - 1;
    const state = finishRoundWith(start, null);
    expect(state.roundWins).toEqual([0, 1]);
  });

  it('draws on an equal share', () => {
    const state = finishRoundWith(fighting(), null);
    expect(state.roundWins).toEqual([0, 0]);
    expect(state.events).toContainEqual({ type: 'roundEnd', winner: null });
  });
});

describe('match flow', () => {
  it('runs a third round at 1-1', () => {
    let state = toNextFight(finishRoundWith(fighting(), 0));
    expect(state.round).toBe(2);
    state = toNextFight(finishRoundWith(state, 1));
    expect(state.round).toBe(3);
    expect(state.phase).toBe('fight');
    expect(state.roundWins).toEqual([1, 1]);
  });

  it('ends the match after two wins', () => {
    let state = toNextFight(finishRoundWith(fighting(), 1));
    state = run(finishRoundWith(state, 1), IDLE, ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(1);
    expect(state.isDraw).toBe(false);
    expect(state.events).toContainEqual({ type: 'matchEnd', winner: 1 });
  });

  it('resets health and positions for a new round but keeps round wins', () => {
    const start = fighting();
    start.fighters[0].x = 900;
    const state = toNextFight(finishRoundWith(start, 0));
    expect(state.fighters[0].x).toBe(START_X[0]);
    expect(state.fighters[1].health).toBe(MAX_HEALTH);
    expect(state.fighters[1].action).toBe('idle');
    expect(state.roundWins).toEqual([1, 0]);
    expect(state.roundTicksLeft).toBe(ROUND_TICKS);
  });

  it('declares a draw at the round limit with equal wins', () => {
    let state = fighting();
    for (let round = 1; round < MAX_ROUNDS; round++) {
      state = toNextFight(finishRoundWith(state, null));
    }
    state = run(finishRoundWith(state, null), IDLE, ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.isDraw).toBe(true);
    expect(state.winner).toBeNull();
  });

  it('gives the match to the player with more wins at the round limit', () => {
    let state = toNextFight(finishRoundWith(fighting(), 0));
    for (let round = 2; round < MAX_ROUNDS; round++) {
      state = toNextFight(finishRoundWith(state, null));
    }
    expect(state.round).toBe(MAX_ROUNDS);
    state = run(finishRoundWith(state, null), IDLE, ROUND_END_TICKS);
    expect(state.phase).toBe('matchEnd');
    expect(state.winner).toBe(0);
    expect(state.isDraw).toBe(false);
  });

  it('changes nothing but the tick once the match has ended', () => {
    let state = toNextFight(finishRoundWith(fighting(), 0));
    state = run(finishRoundWith(state, 0), IDLE, ROUND_END_TICKS);
    const later = run(state, [RIGHT, RIGHT], ARBITRARY_TICKS);
    expect(later).toEqual({ ...state, tick: state.tick + ARBITRARY_TICKS, events: [] });
  });
});

describe('purity across phases', () => {
  it('steps a deep-frozen fight, round-end and intro state without mutating it', () => {
    const ended = finishRoundWith(fighting(), 0);
    for (const state of [fighting(), ended, run(ended, IDLE, ROUND_END_TICKS)]) {
      const frozen = deepFreeze(state);
      const next = stepMatch(frozen, [RIGHT, RIGHT]);
      expect(next).toEqual(JSON.parse(JSON.stringify(next)));
      expect(next.tick).toBe(frozen.tick + 1);
    }
  });
});

describe('airborne KO', () => {
  /** Ends a round with fighter 1 KO'd in mid-air. */
  function koInMidAir(): MatchState {
    const start = fighting();
    start.fighters[1].health = 0;
    start.fighters[1].y = AIRBORNE_Y;
    start.fighters[1].velocityY = 0;
    start.fighters[1].grounded = false;
    return stepMatch(start, IDLE);
  }

  it('keeps gravity running on the KOd fighter until it lands in round end', () => {
    const ended = koInMidAir();
    expect(ended.phase).toBe('roundEnd');
    const falling = run(ended, IDLE, ARBITRARY_TICKS);
    expect(falling.fighters[1].y).toBeLessThan(ended.fighters[1].y);
    const landed = run(ended, IDLE, ROUND_END_TICKS - 1);
    expect(landed.phase).toBe('roundEnd');
    expect(landed.fighters[1].y).toBe(0);
    expect(landed.fighters[1].grounded).toBe(true);
    expect(landed.fighters[1].velocityY).toBe(0);
    expect(landed.fighters[1].action).toBe('ko');
  });

  it('does not move the KOd fighter sideways while it falls', () => {
    const ended = koInMidAir();
    const landed = run(ended, IDLE, ROUND_END_TICKS - 1);
    expect(landed.fighters[1].x).toBe(ended.fighters[1].x);
  });

  it('leaves the fighter still standing frozen', () => {
    const ended = koInMidAir();
    const later = run(ended, IDLE, ARBITRARY_TICKS);
    expect(later.fighters[0]).toEqual(ended.fighters[0]);
  });

  it('does not mutate its input while falling', () => {
    const frozen = deepFreeze(koInMidAir());
    expect(stepMatch(frozen, IDLE).fighters[1].y).toBeLessThan(frozen.fighters[1].y);
  });
});

describe('round-end freeze', () => {
  it('keeps fighters still during the round-end pause', () => {
    const ended = finishRoundWith(fighting(), 0);
    const later = run(ended, [RIGHT, RIGHT], ARBITRARY_TICKS);
    expect(later.fighters).toEqual(ended.fighters);
  });
});

describe('round end physics', () => {
  const DRIFT_SPEED = 6;
  const KNOCKBACK_START = 6;
  const KNOCKBACK_TOTAL = 21;

  /** Ends the round on timeout with both fighters airborne and fighter 0 drifting sideways. */
  function timeoutInAir(): MatchState {
    const start = fighting();
    start.roundTicksLeft = 1;
    for (const fighter of start.fighters) {
      fighter.y = AIRBORNE_Y;
      fighter.grounded = false;
      fighter.action = 'jump';
    }
    start.fighters[0].velocityX = DRIFT_SPEED;
    return stepMatch(start, IDLE);
  }

  it('lets every airborne fighter fall until landing, survivor or not', () => {
    const ended = timeoutInAir();
    expect(ended.phase).toBe('roundEnd');
    const landed = run(ended, IDLE, ROUND_END_TICKS - 1);
    for (const fighter of landed.fighters) {
      expect(fighter.y).toBe(0);
      expect(fighter.grounded).toBe(true);
      expect(fighter.velocityY).toBe(0);
    }
    expect(landed.fighters[0].action).toBe('idle');
  });

  it('holds horizontal velocity at zero during round end', () => {
    const ended = timeoutInAir();
    const landed = run(ended, IDLE, ROUND_END_TICKS - 1);
    expect(landed.fighters[0].velocityX).toBe(0);
    expect(landed.fighters[0].x).toBe(ended.fighters[0].x);
  });

  it('lets knockback of a KOd fighter decay and stop', () => {
    const start = fighting();
    start.fighters[1].health = 0;
    const ended = stepMatch(start, IDLE);
    launchKnockback(ended.fighters[1], DIRECTION_SCALE, 0, KNOCKBACK_START);
    const settled = run(ended, IDLE, ROUND_END_TICKS - 1);
    expect(settled.fighters[1].knockbackX).toBe(0);
    expect(settled.fighters[1].x).toBe(ended.fighters[1].x + KNOCKBACK_TOTAL);
  });
});
