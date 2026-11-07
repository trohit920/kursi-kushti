/**
 * Runs a Rally Rumble or Tournament from first fight to results, on top of ordinary matches. The
 * rules live in the core's run state; this file shows the screens between fights and awards the run
 * once, the moment its state says it is over, by dropping the run as it does so. The results screen
 * comes after, so closing the page on the final bracket cannot lose the award.
 */

import type { DifficultyId } from '../core/ai/difficulty';
import { MATCH_TYPES } from '../core/matchTypes';
import type { RunResult } from '../core/progression';
import {
  type MatchRun,
  nextFight,
  type RunFight,
  type RunKind,
  recordFight,
  runResult,
  startRun,
} from '../core/runs';
import type { FighterDef, MatchState } from '../core/types';
import { bracketModel } from '../ui/bracketModel';
import {
  BRACKET_FIGHT_LABEL,
  BRACKET_RECOUNT_LINE,
  BRACKET_RESULTS_LABEL,
  bracketHeading,
  rumbleBanner,
  rumbleTankLine,
} from '../ui/copy';
import type { Screen } from '../ui/router';
import { bracketScreen } from '../ui/screens/bracket';
import { ROSTER_IDS } from '../ui/selectModel';
import type { MatchSetup } from './game';
import { healthPercent } from './matchResult';
import type { Awarded } from './saveKeeper';
import { randomSeed } from './seed';

/** A heading above the fighters on the pre-match screen. */
export interface FightBanner {
  title: string;
  note: string | null;
}

/** What a run needs from the rest of the app. */
export interface RunHost {
  requireDef(fighterId: string): FighterDef;
  showPlain(screen: Screen): void;
  /** Shows the moment before a fight; a null onBack means it cannot be left. */
  showFight(setup: MatchSetup, banner: FightBanner, onBack: (() => void) | null): void;
  /** Awards the run to the save and stores it, without showing anything. */
  awardRun(result: RunResult): Awarded;
  /** Shows the results of a run that was already awarded. */
  showRunResults(result: RunResult, award: Awarded, lastOpponentId: string | null): void;
  /** Leaves a run that has not had a fight yet. */
  leave(): void;
}

/** Runs one run at a time. */
export class RunFlow {
  private readonly host: RunHost;
  private run: MatchRun | null = null;
  private fightsPlayed = 0;
  private lastOpponentId: string | null = null;

  constructor(host: RunHost) {
    this.host = host;
  }

  /** True while a run has fights left to report. */
  isActive(): boolean {
    return this.run !== null;
  }

  /** Starts a new run and shows its first step. */
  begin(kind: RunKind, playerId: string, difficulty: DifficultyId): void {
    this.fightsPlayed = 0;
    this.lastOpponentId = null;
    const run = startRun(kind, { seed: randomSeed(), playerId, roster: ROSTER_IDS, difficulty });
    this.run = run;
    this.showStep(run, null);
  }

  /** Drops the run with no award, for a quit from the pause menu. */
  abandon(): void {
    this.run = null;
    this.fightsPlayed = 0;
    this.lastOpponentId = null;
  }

  /** Takes in a finished fight, and either moves on or ends the run, awarding it this one time. */
  fightEnded(state: MatchState): void {
    const before = this.run;
    if (before === null) return;
    const player = state.fighters[0];
    this.fightsPlayed += 1;
    const after = recordFight(before, state);
    const result = runResult(after, healthPercent(player.health, player.maxHealth));
    if (result === null) {
      this.run = after;
      this.showStep(after, this.stepNote(after, state));
      return;
    }
    this.run = null;
    const award = this.host.awardRun(result);
    if (after.kind === 'rally') this.host.showRunResults(result, award, this.lastOpponentId);
    else this.showFinalBracket(after, result, award);
  }

  /** The line shown before the next fight. */
  private stepNote(run: MatchRun, state: MatchState): string | null {
    if (run.kind === 'tournament') return state.winner === null ? BRACKET_RECOUNT_LINE : null;
    const health = run.state.carried?.health ?? 0;
    return rumbleTankLine(healthPercent(health, state.fighters[0].maxHealth));
  }

  /** Shows what comes before the next fight: the bracket, or straight to the fight in a rumble. */
  private showStep(run: MatchRun, note: string | null): void {
    const fight = nextFight(run);
    if (fight === null) return;
    if (run.kind === 'rally') {
      this.showFight(run, fight, note, this.leaveIfUnfought());
      return;
    }
    const model = bracketModel(run.state, this.nameOf);
    const heading = bracketHeading(model.nextLabel);
    const screen = bracketScreen({
      model,
      heading,
      note,
      actionLabel: BRACKET_FIGHT_LABEL,
      onAction: () => this.showFight(run, fight, null, () => this.showStep(run, note)),
      onBack: this.leaveIfUnfought(),
    });
    this.host.showPlain(screen);
  }

  /** Shows the moment before a fight of the run. */
  private showFight(
    run: MatchRun,
    fight: RunFight,
    note: string | null,
    onBack: (() => void) | null,
  ): void {
    this.lastOpponentId = fight.opponentId;
    const title =
      run.kind === 'rally'
        ? rumbleBanner(fight.number, fight.total)
        : bracketHeading(bracketModel(run.state, this.nameOf).nextLabel);
    this.host.showFight(this.setupFor(run, fight), { title, note }, onBack);
  }

  /** The back button of the screens before the first fight; after that the pause menu is the way out. */
  private leaveIfUnfought(): (() => void) | null {
    if (this.fightsPlayed > 0) return null;
    return () => {
      this.run = null;
      this.host.leave();
    };
  }

  /** Shows the finished bracket; the run is already awarded, and the button only moves on to results. */
  private showFinalBracket(run: MatchRun, result: RunResult, award: Awarded): void {
    if (run.kind !== 'tournament') return;
    const screen = bracketScreen({
      model: bracketModel(run.state, this.nameOf),
      heading: bracketHeading(null),
      note: null,
      actionLabel: BRACKET_RESULTS_LABEL,
      onAction: () => this.host.showRunResults(result, award, this.lastOpponentId),
      onBack: null,
    });
    this.host.showPlain(screen);
  }

  /** Builds the match setup of one fight. */
  private setupFor(run: MatchRun, fight: RunFight): MatchSetup {
    const playerId = run.state.playerId;
    return {
      mode: 'ai',
      fighterIds: [playerId, fight.opponentId],
      defs: [this.host.requireDef(playerId), this.host.requireDef(fight.opponentId)],
      difficulty: fight.difficulty,
      seed: randomSeed(),
      arena: MATCH_TYPES[run.kind].arena,
      maxRounds: fight.maxRounds,
      playerStart: fight.playerStart,
      introLabel: run.kind === 'rally' ? rumbleBanner(fight.number, fight.total) : null,
    };
  }

  /** A fighter's display name. */
  private readonly nameOf = (fighterId: string): string => this.host.requireDef(fighterId).name;
}
