/**
 * Shows how a finished match or run went. It awards the result to the save exactly once, builds the
 * results screen with its three buttons, and stands the fighters on the shared stage: the winner up,
 * the loser flat. A match quit from the pause menu never comes here, so it earns nothing.
 */

import { isNoManStanding } from '../core/modes/noMans';
import type { RunResult } from '../core/progression';
import type { FighterDef, MatchState } from '../core/types';
import type { PortraitStage } from '../render/portrait';
import { resultsModel, runResultsModel } from '../ui/resultsModel';
import type { Screen } from '../ui/router';
import { resultsScreen } from '../ui/screens/results';
import type { SelectMode } from '../ui/selectModel';
import type { Game, MatchSetup } from './game';
import { buildMatchResult } from './matchResult';
import type { RunFlow } from './runFlow';
import type { SaveKeeper } from './saveKeeper';
import { randomSeed } from './seed';

/** Stage slots on the results screen: winner, then the loser, clear of the text on the left. */
const RESULTS_ANCHORS = [0.16, 0.62] as const;

/** What the results need from the rest of the app. */
export interface ResultsHost {
  requireDef(fighterId: string): FighterDef;
  /** Shows a screen with the live stage behind it; returns the stage, or null without WebGL. */
  showWithStage(screen: Screen, anchors: readonly [number, number]): PortraitStage | null;
  startMatch(setup: MatchSetup): void;
  showSelect(mode: SelectMode): void;
  showMenu(): void;
}

/** Awards and shows the end of matches and runs. */
export class ResultsFlow {
  private readonly keeper: SaveKeeper;
  private readonly runs: RunFlow;
  private readonly game: Game;
  private readonly host: ResultsHost;

  constructor(keeper: SaveKeeper, runs: RunFlow, game: Game, host: ResultsHost) {
    this.keeper = keeper;
    this.runs = runs;
    this.game = game;
    this.host = host;
  }

  /** Awards a finished run, once, because the run flow calls this as it drops the run; shows results. */
  finishRun(result: RunResult, lastOpponentId: string | null): void {
    const { before, after } = this.keeper.awardRun(result);
    const model = runResultsModel(before, after, result);
    const screen = resultsScreen(model, this.keeper.storageAvailable, {
      rematch: () => this.runs.begin(result.kind, result.playerFighterId, result.difficulty),
      changeFighter: () => this.host.showSelect('ai'),
      mainMenu: () => this.host.showMenu(),
    });
    const stage = this.host.showWithStage(screen, RESULTS_ANCHORS);
    const player = this.host.requireDef(result.playerFighterId);
    if (result.won || lastOpponentId === null) {
      stage?.show(0, player, 'winner');
      stage?.show(1, null);
      return;
    }
    stage?.show(0, this.host.requireDef(lastOpponentId), 'winner');
    stage?.show(1, player, 'knockedOut');
  }

  /** Hands a fight of a run to the run; any other match is awarded and stored exactly once here. */
  finishMatch(state: MatchState, setup: MatchSetup): void {
    if (this.runs.isActive()) {
      this.game.stop();
      this.runs.fightEnded(state);
      return;
    }
    const result = buildMatchResult(state, setup);
    const { before, after } = this.keeper.awardMatch(result);
    this.game.stop();
    const names = [setup.defs[0].name, setup.defs[1].name] as const;
    const noManStanding = isNoManStanding(state);
    const model = resultsModel({ before, after, result, state, names, noManStanding });
    const screen = resultsScreen(model, this.keeper.storageAvailable, {
      rematch: () => this.host.startMatch({ ...setup, seed: randomSeed() }),
      changeFighter: () => this.host.showSelect(setup.mode),
      mainMenu: () => this.host.showMenu(),
    });
    const stage = this.host.showWithStage(screen, RESULTS_ANCHORS);
    showFinalStandings(stage, state, setup);
  }
}

/** Stands the winner on the stage and lays the loser flat; a draw leaves both standing. */
function showFinalStandings(
  stage: PortraitStage | null,
  state: MatchState,
  setup: MatchSetup,
): void {
  if (state.winner === null) {
    stage?.show(0, setup.defs[0]);
    stage?.show(1, setup.defs[1]);
    return;
  }
  const loser = state.winner === 0 ? 1 : 0;
  stage?.show(0, setup.defs[state.winner], 'winner');
  stage?.show(1, setup.defs[loser], 'knockedOut');
}
