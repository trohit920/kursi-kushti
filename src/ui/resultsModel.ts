/**
 * Pure view-model of the results screen: the headline, a line of commentary, points gained and any
 * fighters this match unlocked. It compares the save before and after the award, and only reads.
 */

import { getFighterDef } from '../core/data/fighters';
import type { MatchResult, RunResult, SaveData } from '../core/progression';
import type { MatchState } from '../core/types';
import { NO_MAN_STANDING_TITLE, RESULT_QUIPS, RUN_HEADLINES, runScoreLine } from './copy';

/** Winning margin in rounds that counts as a sweep. */
const SWEEP_MARGIN = 2;

/** What the results screen needs to know. */
export interface ResultsInput {
  before: SaveData;
  after: SaveData;
  result: MatchResult;
  state: Pick<MatchState, 'winner' | 'isDraw' | 'roundWins'>;
  names: readonly [string, string];
  /** True for the double KO of No Man Standing, whose draw has a title of its own. */
  noManStanding?: boolean;
}

/** What the results screen shows. */
export interface ResultsModel {
  headline: string;
  quip: string;
  rounds: [number, number];
  /** The score beside the commentary, such as rounds won or rivals beaten. */
  scoreLine: string;
  /** False in hotseat, where no points are at stake. */
  showApproval: boolean;
  approvalGained: number;
  approvalTotal: number;
  /** Names of fighters this match unlocked. */
  newUnlocks: string[];
}

/** Headline of a finished match. */
export function matchResultText(
  state: Pick<MatchState, 'winner'>,
  names: readonly [string, string],
): string {
  return state.winner === null ? "It's a draw!" : `${names[state.winner]} wins!`;
}

/** Picks the line of commentary for how the match went. */
function quipFor(input: ResultsInput): string {
  const { result, state } = input;
  if (state.winner === null) return RESULT_QUIPS.draw;
  if (result.mode === 'ai' && !result.playerWon) return RESULT_QUIPS.loss;
  const margin = Math.abs(state.roundWins[0] - state.roundWins[1]);
  return margin >= SWEEP_MARGIN ? RESULT_QUIPS.sweep : RESULT_QUIPS.close;
}

/** The names of fighters that are unlocked after an award and were not before it. */
function newlyUnlocked(before: SaveData, after: SaveData): string[] {
  return after.unlocked
    .filter((id) => !before.unlocked.includes(id))
    .map((id) => getFighterDef(id).name);
}

/** The headline of a finished run. */
function runHeadline(result: RunResult): string {
  if (result.kind === 'rally') return result.won ? RUN_HEADLINES.rallyWon : RUN_HEADLINES.rallyLost;
  return result.won ? RUN_HEADLINES.tournamentWon : RUN_HEADLINES.tournamentLost;
}

/** Works out the results screen of a finished run from the save before and after its one award. */
export function runResultsModel(
  before: SaveData,
  after: SaveData,
  result: RunResult,
): ResultsModel {
  return {
    headline: runHeadline(result),
    quip: result.won ? RESULT_QUIPS.sweep : RESULT_QUIPS.loss,
    rounds: [result.beaten.length, 0],
    scoreLine: runScoreLine(result.kind, result.beaten.length),
    showApproval: true,
    approvalGained: after.approval - before.approval,
    approvalTotal: after.approval,
    newUnlocks: newlyUnlocked(before, after),
  };
}

/** Works out the results screen from the match and the save before and after the award. */
export function resultsModel(input: ResultsInput): ResultsModel {
  const { before, after, result, state, names } = input;
  return {
    headline: input.noManStanding === true ? NO_MAN_STANDING_TITLE : matchResultText(state, names),
    quip: quipFor(input),
    rounds: [state.roundWins[0], state.roundWins[1]],
    scoreLine: `${state.roundWins[0]} - ${state.roundWins[1]}`,
    showApproval: result.mode === 'ai',
    approvalGained: after.approval - before.approval,
    approvalTotal: after.approval,
    newUnlocks: newlyUnlocked(before, after),
  };
}
