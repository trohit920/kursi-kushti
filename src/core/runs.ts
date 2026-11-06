/**
 * One seam over the two multi-fight match types, so the flow can ask the same three questions of
 * either: what is the next fight, what did the last one change, and how did the run end.
 */

import type { DifficultyId } from './ai/difficulty';
import { MAX_ROUNDS_SINGLE_FALL } from './constants';
import type { BeatenOpponent, RunResult } from './progression';
import {
  createRumble,
  type FinishedFight,
  RUMBLE_OPPONENTS,
  type RumbleState,
  recordRumbleFight,
  rumbleOpponent,
} from './rumble';
import {
  BRACKET_ROUNDS,
  createTournament,
  playerMatchIndex,
  playerMatchTier,
  playerOpponent,
  recordPlayerMatch,
  roundOfMatch,
  type TournamentState,
} from './tournament';
import type { CarriedFighter } from './types';

/** The match types that are a run of fights. */
export type RunKind = 'rally' | 'tournament';

/** What starts a run. */
export interface RunConfig {
  seed: number;
  playerId: string;
  roster: readonly string[];
  difficulty: DifficultyId;
}

/** A run in progress, of either kind. */
export type MatchRun =
  | { kind: 'rally'; state: RumbleState }
  | { kind: 'tournament'; state: TournamentState };

/** What the next fight of a run asks for. */
export interface RunFight {
  opponentId: string;
  difficulty: DifficultyId;
  /** Which fight of the run this is, from 1. */
  number: number;
  /** The most fights the run can hold. */
  total: number;
  /** Rounds in the fight; null keeps the normal best of three. */
  maxRounds: number | null;
  /** What the player brings from the fight before; null means fresh. */
  playerStart: CarriedFighter | null;
}

/** Starts a run of a kind. */
export function startRun(kind: RunKind, config: RunConfig): MatchRun {
  return kind === 'rally'
    ? { kind, state: createRumble(config) }
    : { kind, state: createTournament(config) };
}

/** The next fight of a rumble, or null once it is over. */
function nextRumbleFight(state: RumbleState): RunFight | null {
  const opponentId = rumbleOpponent(state);
  if (opponentId === null) return null;
  return {
    opponentId,
    difficulty: state.difficulty,
    number: state.fightIndex + 1,
    total: RUMBLE_OPPONENTS,
    maxRounds: MAX_ROUNDS_SINGLE_FALL,
    playerStart: state.carried,
  };
}

/** The next fight of a tournament, or null once it is over. */
function nextTournamentFight(state: TournamentState): RunFight | null {
  const opponentId = playerOpponent(state);
  const difficulty = playerMatchTier(state);
  const index = playerMatchIndex(state);
  if (opponentId === null || difficulty === null || index === null) return null;
  return {
    opponentId,
    difficulty,
    number: roundOfMatch(index) + 1,
    total: BRACKET_ROUNDS,
    maxRounds: null,
    playerStart: null,
  };
}

/** The next fight of a run, or null once it is over. */
export function nextFight(run: MatchRun): RunFight | null {
  return run.kind === 'rally' ? nextRumbleFight(run.state) : nextTournamentFight(run.state);
}

/** Applies a finished fight; a drawn tournament match changes nothing, so it is simply fought again. */
export function recordFight(run: MatchRun, match: FinishedFight): MatchRun {
  if (run.kind === 'rally') return { kind: run.kind, state: recordRumbleFight(run.state, match) };
  if (match.winner === null) return run;
  return { kind: run.kind, state: recordPlayerMatch(run.state, match.winner === 0) };
}

/** Who the player has beaten so far, on what tier. */
function beatenSoFar(run: MatchRun): BeatenOpponent[] {
  if (run.kind === 'tournament') return run.state.beaten;
  return run.state.beaten.map((fighterId) => ({ fighterId, difficulty: run.state.difficulty }));
}

/** How a finished run scores, or null while it is still going. */
export function runResult(run: MatchRun, healthPct: number): RunResult | null {
  const status = run.state.status;
  if (status === 'fighting' || status === 'playing') return null;
  return {
    kind: run.kind,
    playerFighterId: run.state.playerId,
    difficulty: run.state.difficulty,
    won: status === 'won' || status === 'champion',
    beaten: beatenSoFar(run),
    healthPct,
  };
}
