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
import type { RulesKind } from '../core/modes/modeTypes';
import type { CarriedFighter, FighterDef, GameEvent, InputFrame, MatchState } from '../core/types';
import { framesFromHeld, KEY_LAYOUTS } from '../input/keyboard';
import { mergeFrames } from '../input/merge';

/** Added to the match seed so the AI's generator is independent of the match's. */
const AI_SEED_OFFSET = 7919;
const AI_SIDE = 1;
/** A gap this long straight after a match's first frame is that frame's own cost, not play time, in ms. */
const FIRST_FRAME_STALL_MS = 100;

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
  /** Which rules it runs under; absent means classic. */
  rules?: RulesKind | null;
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
  /** Draws the state; elapsedMs is the real time since the last update, zero while nothing runs. */
  update(state: MatchState, elapsedMs?: number): void;
  /** Receives the events of one simulation step, with the state after that step. */
  consume(events: readonly GameEvent[], state: MatchState): void;
}

/** The resources of one match; the game disposes them when the match stops. */
export interface MatchSession {
  view: GameView;
  hud: GameHud;
  /** Returns the keys to apply to the next simulation step. */
  readHeld(): ReadonlySet<string>;
  /**
   * Reads the gamepads once for a frame: player 1's frame and player 2's frame. Absent means no
   * pads; the frames may be reused by the session, so the game uses them before the next read.
   */
  readPads?(): readonly [InputFrame, InputFrame] | null;
  /** Forgets every held key and press, when the match pauses; absent means nothing to forget. */
  releaseInput?(): void;
  /** Starts taking input again after a pause; absent means nothing was stopped. */
  resumeInput?(): void;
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

/** The part of a frame that failed, in words a player can read. */
export type LoopPart = 'simulation' | 'effects and sound' | 'drawing' | 'match end';

/** Everything a game is built from. */
export interface GameConfig {
  frames: FrameScheduler;
  createSession(setup: MatchSetup): MatchSession;
  /** Called once per match, from a frame, when the match ends; it may stop the game. */
  onMatchEnd(state: MatchState, setup: MatchSetup): void;
  /** Sound for each step's events; absent means silent. */
  audio?: GameAudio;
  /** Called after a frame threw and the match was stopped; absent means nothing is told. */
  onCrash?(part: LoopPart, cause: unknown): void;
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
  /** True until time has been counted once, so the clock starts after the first frame is up. */
  clockWaiting: boolean;
  endReported: boolean;
  /** True while the pause menu is up; no frame is pending then. */
  paused: boolean;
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

/** Marks which part of a frame threw, so the loop can say what stopped. */
class LoopError extends Error {
  readonly part: LoopPart;
  readonly origin: unknown;

  constructor(part: LoopPart, origin: unknown) {
    super(`The ${part} failed.`);
    this.name = 'LoopError';
    this.part = part;
    this.origin = origin;
  }
}

/** Runs a piece of a frame, naming the part if it throws. */
function guarded<T>(part: LoopPart, work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw new LoopError(part, error);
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
    const session = this.config.createSession(setup);
    try {
      this.match = this.buildMatch(setup, session);
    } catch (error) {
      session.dispose();
      throw error;
    }
    this.match.frameHandle = this.config.frames.request(this.onFrame);
  }

  /** Whether the running match is paused. */
  isPaused(): boolean {
    return this.match?.paused ?? false;
  }

  /** Freezes the match: no frame is pending, held keys are forgotten, and time stands still. */
  pause(): void {
    const match = this.match;
    if (match === null || match.paused) return;
    match.paused = true;
    if (match.frameHandle !== null) this.config.frames.cancel(match.frameHandle);
    match.frameHandle = null;
    match.session.releaseInput?.();
  }

  /** Carries on from the same tick; the first frame back counts no time, so the clock never jumps. */
  resume(): void {
    const match = this.match;
    if (match === null || !match.paused) return;
    match.paused = false;
    match.lastFrameMs = null;
    match.session.resumeInput?.();
    match.frameHandle = this.config.frames.request(this.onFrame);
  }

  /** Builds the state of a new match around its session. */
  private buildMatch(setup: MatchSetup, session: MatchSession): RunningMatch {
    return {
      setup,
      session,
      state: createMatch({
        fighterIds: setup.fighterIds,
        seed: setup.seed,
        defs: setup.defs,
        maxRounds: setup.maxRounds ?? null,
        playerStart: setup.playerStart ?? null,
        rules: setup.rules ?? null,
      }),
      memory: setup.mode === 'ai' ? createAiMemory(setup.seed + AI_SEED_OFFSET) : null,
      clock: createClock(),
      frameHandle: null,
      lastFrameMs: null,
      clockWaiting: true,
      endReported: false,
      paused: false,
    };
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
    if (match === null || match.paused) return;
    const { clock, steps } = advanceClock(match.clock, elapsedMs);
    match.clock = clock;
    const pads = match.session.readPads?.() ?? null;
    for (let i = 0; i < steps; i++) this.step(match, pads);
    guarded('drawing', () => {
      match.session.view.sync(match.state, match.clock.carry / MS_PER_SECOND);
      match.session.hud.update(match.state, elapsedMs);
    });
    if (match.state.phase === 'matchEnd' && !match.endReported) {
      match.endReported = true;
      guarded('match end', () => this.config.onMatchEnd(match.state, match.setup));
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
    try {
      this.advance(this.playTimeOf(match, nowMs));
    } catch (error) {
      if (!(error instanceof LoopError)) throw error;
      this.abort(match, error);
      return;
    }
    if (this.match !== match || match.paused) return;
    match.lastFrameMs = nowMs;
    match.frameHandle = this.config.frames.request(this.onFrame);
  };

  /** Real time to count for this frame; a slow first frame counts for nothing, so no intro is lost. */
  private playTimeOf(match: RunningMatch, nowMs: number): number {
    if (match.lastFrameMs === null) return 0;
    const elapsedMs = nowMs - match.lastFrameMs;
    if (!match.clockWaiting) return elapsedMs;
    match.clockWaiting = false;
    return elapsedMs >= FIRST_FRAME_STALL_MS ? 0 : elapsedMs;
  }

  /** Ends a match whose frame threw, then tells the app which part failed. */
  private abort(match: RunningMatch, error: LoopError): void {
    try {
      if (this.match === match) this.stop();
    } finally {
      this.config.onCrash?.(error.part, error.origin);
    }
  }

  /** Runs one simulation step and hands its events to the view straight away. */
  private step(match: RunningMatch, pads: readonly [InputFrame, InputFrame] | null): void {
    match.state = guarded('simulation', () => {
      const held = match.session.readHeld();
      const first = framesFromHeld(held, KEY_LAYOUTS[0]);
      const inputs: [InputFrame, InputFrame] = [
        pads === null ? first : mergeFrames(first, pads[0]),
        this.playerTwoInput(match, held, pads?.[1] ?? null),
      ];
      return stepMatch(match.state, inputs);
    });
    guarded('effects and sound', () => {
      match.session.view.consume(match.state.events);
      match.session.hud.consume(match.state.events, match.state);
      this.config.audio?.consume(match.state.events);
    });
  }

  /** Player 2's input: the second key layout and pad in hotseat, otherwise the AI's decision. */
  private playerTwoInput(
    match: RunningMatch,
    held: ReadonlySet<string>,
    pad: InputFrame | null,
  ): InputFrame {
    if (match.memory === null || match.setup.difficulty === null) {
      const keys = framesFromHeld(held, KEY_LAYOUTS[1]);
      return pad === null ? keys : mergeFrames(keys, pad);
    }
    const params = DIFFICULTIES[match.setup.difficulty];
    const decision = decideAi(match.state, AI_SIDE, params, match.memory);
    match.memory = decision.memory;
    return decision.input;
  }
}
