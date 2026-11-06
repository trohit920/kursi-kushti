/**
 * Owns the game loop: requestAnimationFrame feeds the fixed-step clock, the clock decides how many
 * simulation steps run, and each step's events reach the view. Player 1 is the keyboard and player
 * 2 the AI in this phase. The view and HUD are narrow interfaces, so this file needs no DOM or WebGL.
 */

import { type AiMemory, createAiMemory, decideAi } from '../core/ai/ai';
import { DIFFICULTIES, type DifficultyId } from '../core/ai/difficulty';
import { advanceClock, type ClockState, createClock } from '../core/clock';
import { MS_PER_SECOND } from '../core/constants';
import { createMatch, stepMatch } from '../core/match';
import type { GameEvent, MatchState } from '../core/types';
import { framesFromHeld, KEY_LAYOUTS } from '../input/keyboard';

/** Added to the match seed so the AI's generator is independent of the match's. */
const AI_SEED_OFFSET = 7919;
const AI_SIDE = 1;

/** What the game needs from the 3D view. */
export interface GameView {
  /** Receives the events of one simulation step. */
  consume(events: readonly GameEvent[]): void;
  /** Draws the state; alpha in 0..1 is how far the frame sits between the last two ticks. */
  sync(state: MatchState, alpha: number): void;
}

/** What the game needs from the HUD. */
export interface GameHud {
  update(state: MatchState): void;
  /** Receives the events of one simulation step, with the state after that step. */
  consume(events: readonly GameEvent[], state: MatchState): void;
}

/** Everything a game is built from. */
export interface GameConfig {
  fighterIds: [string, string];
  seed: number;
  difficulty: DifficultyId;
  view: GameView;
  hud: GameHud;
  /** Returns the keys to apply to the next simulation step. */
  readHeld: () => ReadonlySet<string>;
}

/** Runs a match against the AI and keeps the view and HUD in step with it. */
export class Game {
  private readonly config: GameConfig;
  private seed: number;
  private state: MatchState;
  private memory: AiMemory;
  private clock: ClockState = createClock();
  private frameHandle: number | null = null;
  private lastFrameMs: number | null = null;

  constructor(config: GameConfig) {
    this.config = config;
    this.seed = config.seed;
    this.state = createMatch({ fighterIds: config.fighterIds, seed: this.seed });
    this.memory = createAiMemory(this.seed + AI_SEED_OFFSET);
  }

  /** Returns the current match state. */
  getState(): MatchState {
    return this.state;
  }

  /** Advances the clock by real elapsed time, runs the steps due, and updates view and HUD. */
  advance(elapsedMs: number): void {
    const { clock, steps } = advanceClock(this.clock, elapsedMs);
    this.clock = clock;
    for (let i = 0; i < steps; i++) this.step();
    this.config.view.sync(this.state, this.clock.carry / MS_PER_SECOND);
    this.config.hud.update(this.state);
  }

  /** Replaces the match state; for dev and test hooks only, never called by normal play. */
  debugReplaceState(state: MatchState): void {
    this.state = state;
  }

  /** Starts a fresh match with the next seed. */
  rematch(): void {
    this.seed += 1;
    this.state = createMatch({ fighterIds: this.config.fighterIds, seed: this.seed });
    this.memory = createAiMemory(this.seed + AI_SEED_OFFSET);
    this.clock = createClock();
  }

  /** Starts the animation-frame loop. */
  start(): void {
    const onFrame = (nowMs: number): void => {
      this.advance(nowMs - (this.lastFrameMs ?? nowMs));
      this.lastFrameMs = nowMs;
      this.frameHandle = requestAnimationFrame(onFrame);
    };
    this.frameHandle = requestAnimationFrame(onFrame);
  }

  /** Stops the animation-frame loop. */
  stop(): void {
    if (this.frameHandle !== null) cancelAnimationFrame(this.frameHandle);
    this.frameHandle = null;
    this.lastFrameMs = null;
  }

  /** Runs one simulation step and hands its events to the view straight away. */
  private step(): void {
    const human = framesFromHeld(this.config.readHeld(), KEY_LAYOUTS[0]);
    const params = DIFFICULTIES[this.config.difficulty];
    const decision = decideAi(this.state, AI_SIDE, params, this.memory);
    this.memory = decision.memory;
    this.state = stepMatch(this.state, [human, decision.input]);
    this.config.view.consume(this.state.events);
    this.config.hud.consume(this.state.events, this.state);
  }
}
