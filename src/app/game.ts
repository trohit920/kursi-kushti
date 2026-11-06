/**
 * Owns the match loop: animation frames feed the fixed-step clock, the clock decides how many
 * simulation steps run, and each step's events reach the view and HUD. Each start builds one session
 * through a factory and each stop disposes it, so this file needs no DOM or WebGL and cannot leak.
 */

import { type AiMemory, createAiMemory, decideAi } from '../core/ai/ai';
import { DIFFICULTIES, type DifficultyId } from '../core/ai/difficulty';
import { advanceClock, type ClockState, createClock } from '../core/clock';
import { MS_PER_SECOND } from '../core/constants';
import { createMatch, stepMatch } from '../core/match';
import type { ArenaId } from '../core/matchTypes';
import type { CarriedFighter, FighterDef, GameEvent, InputFrame, MatchState } from '../core/types';
import { framesFromHeld, KEY_LAYOUTS } from '../input/keyboard';

/** Added to the match seed so the AI's generator is independent of the match's. */
const AI_SEED_OFFSET = 7919;
const AI_SIDE = 1;

/** Everything that defines a match. */
export interface MatchSetup {
  mode: 'ai' | 'hotseat';
  fighterIds: [string, string];
  /** The two fighters' definitions, resolved by the app so custom fighters need no global registry. */
  defs: [FighterDef, FighterDef];
  /** AI strength; null in hotseat, where nobody is the AI. */
  difficulty: DifficultyId | null;
  seed: number;
  /** Where it is fought. */
  arena: ArenaId;
  /** Rounds it is limited to; absent keeps the normal best of three. */
  maxRounds?: number | null;
  /** What player 1 brings from the fight before in a run; absent means fresh. */
  playerStart?: CarriedFighter | null;
  /** Shown instead of the round number before a single-fall fight, such as "FIGHT 2 OF 5". */
  introLabel?: string | null;
}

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

/** The resources of one match; the game disposes them when the match stops. */
export interface MatchSession {
  view: GameView;
  hud: GameHud;
  /** Returns the keys to apply to the next simulation step. */
  readHeld(): ReadonlySet<string>;
  dispose(): void;
}

/** The animation-frame calls the game uses; tests drive their own. */
export interface FrameScheduler {
  request(callback: (nowMs: number) => void): number;
  cancel(handle: number): void;
}

/** What the game needs from the sound system; optional, so a game runs silent without it. */
export interface GameAudio {
  /** Receives the events of one simulation step. */
  consume(events: readonly GameEvent[]): void;
  /** Cuts any sound still ringing; called when the match stops. */
  stop(): void;
}

/** Everything a game is built from. */
export interface GameConfig {
  frames: FrameScheduler;
  createSession(setup: MatchSetup): MatchSession;
  /** Called once per match, from a frame, when the match ends; it may stop the game. */
  onMatchEnd(state: MatchState, setup: MatchSetup): void;
  /** Sound for each step's events; absent means silent. */
  audio?: GameAudio;
}

/** The state of the match being played. */
interface RunningMatch {
  setup: MatchSetup;
  session: MatchSession;
  state: MatchState;
  /** Null in hotseat, where player 2 is a person. */
  memory: AiMemory | null;
  clock: ClockState;
  frameHandle: number | null;
  lastFrameMs: number | null;
  endReported: boolean;
}

/** Raised when a Versus AI match is started with no difficulty. */
export class MissingDifficultyError extends Error {
  constructor() {
    super('A match against the AI needs a difficulty.');
    this.name = 'MissingDifficultyError';
  }
}

/** Raised when the match state is asked for while no match has been started. */
export class NoMatchError extends Error {
  constructor() {
    super('No match has been started.');
    this.name = 'NoMatchError';
  }
}

/** Runs one match at a time and keeps its view and HUD in step with it. */
export class Game {
  private readonly config: GameConfig;
  private match: RunningMatch | null = null;
  private lastState: MatchState | null = null;

  constructor(config: GameConfig) {
    this.config = config;
  }

  /** Whether a match is running. */
  isRunning(): boolean {
    return this.match !== null;
  }

  /** Returns the state of the running match, or of the last one once it has stopped. */
  getState(): MatchState {
    const state = this.match?.state ?? this.lastState;
    if (state === null) throw new NoMatchError();
    return state;
  }

  /** Starts a match and its frame loop; ignored while one is running, so a loop can never double. */
  start(setup: MatchSetup): void {
    if (this.match !== null) return;
    if (setup.mode === 'ai' && setup.difficulty === null) throw new MissingDifficultyError();
    this.match = {
      setup,
      session: this.config.createSession(setup),
      state: createMatch({
        fighterIds: setup.fighterIds,
        seed: setup.seed,
        defs: setup.defs,
        maxRounds: setup.maxRounds ?? null,
        playerStart: setup.playerStart ?? null,
      }),
      memory: setup.mode === 'ai' ? createAiMemory(setup.seed + AI_SEED_OFFSET) : null,
      clock: createClock(),
      frameHandle: null,
      lastFrameMs: null,
      endReported: false,
    };
    this.match.frameHandle = this.config.frames.request(this.onFrame);
  }

  /** Stops the loop and disposes the session; does nothing when no match is running. */
  stop(): void {
    const match = this.match;
    if (match === null) return;
    if (match.frameHandle !== null) this.config.frames.cancel(match.frameHandle);
    this.lastState = match.state;
    this.match = null;
    match.session.dispose();
    this.config.audio?.stop();
  }

  /** Advances the clock by real elapsed time, runs the steps due, and updates view and HUD. */
  advance(elapsedMs: number): void {
    const match = this.match;
    if (match === null) return;
    const { clock, steps } = advanceClock(match.clock, elapsedMs);
    match.clock = clock;
    for (let i = 0; i < steps; i++) this.step(match);
    match.session.view.sync(match.state, match.clock.carry / MS_PER_SECOND);
    match.session.hud.update(match.state);
    if (match.state.phase === 'matchEnd' && !match.endReported) {
      match.endReported = true;
      this.config.onMatchEnd(match.state, match.setup);
    }
  }

  /** Replaces the match state; for dev and test hooks only, never called by normal play. */
  debugReplaceState(state: MatchState): void {
    if (this.match !== null) this.match.state = state;
  }

  /** Runs one frame and asks for the next, unless the frame's end handler stopped this match. */
  private readonly onFrame = (nowMs: number): void => {
    const match = this.match;
    if (match === null) return;
    this.advance(nowMs - (match.lastFrameMs ?? nowMs));
    if (this.match !== match) return;
    match.lastFrameMs = nowMs;
    match.frameHandle = this.config.frames.request(this.onFrame);
  };

  /** Runs one simulation step and hands its events to the view straight away. */
  private step(match: RunningMatch): void {
    const held = match.session.readHeld();
    const inputs: [InputFrame, InputFrame] = [
      framesFromHeld(held, KEY_LAYOUTS[0]),
      this.playerTwoInput(match, held),
    ];
    match.state = stepMatch(match.state, inputs);
    match.session.view.consume(match.state.events);
    match.session.hud.consume(match.state.events, match.state);
    this.config.audio?.consume(match.state.events);
  }

  /** Player 2's input: the second key layout in hotseat, otherwise the AI's decision. */
  private playerTwoInput(match: RunningMatch, held: ReadonlySet<string>): InputFrame {
    if (match.memory === null || match.setup.difficulty === null) {
      return framesFromHeld(held, KEY_LAYOUTS[1]);
    }
    const params = DIFFICULTIES[match.setup.difficulty];
    const decision = decideAi(match.state, AI_SIDE, params, match.memory);
    match.memory = decision.memory;
    return decision.input;
  }
}
