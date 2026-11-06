/**
 * The whole trip through the game: title, menus, select, match, results and back. It holds the save
 * and the one shared portrait stage, starts and stops the one Game, and shows each screen with what
 * it needs. Screens only report what the player did, so all the navigation is readable here.
 */

import { AudioManager } from '../audio/audioManager';
import type { TrackId } from '../audio/music';
import { sfxForEvent } from '../audio/sfxMap';
import type { DifficultyId } from '../core/ai/difficulty';
import {
  type CustomFighterSpec,
  newCustomId,
  removeCustomSpec,
  resolveFighterDef,
  saveCustomSpec,
} from '../core/customFighter';
import { type ArenaId, MATCH_TYPES, type MatchTypeId } from '../core/matchTypes';
import {
  awardMatch,
  awardRun,
  purchaseUnlock,
  type RunResult,
  type SaveData,
} from '../core/progression';
import type { FighterDef, GameEvent, MatchState } from '../core/types';
import { KEY_LAYOUTS } from '../input/keyboard';
import { PortraitStage } from '../render/portrait';
import { WebGlUnavailableError } from '../render/webgl';
import { DIFFICULTY_NAMES, RUMBLE_RIVAL_NAME, TOURNAMENT_RIVAL_NAME } from '../ui/copy';
import { resultsModel, runResultsModel } from '../ui/resultsModel';
import { Router, type Screen } from '../ui/router';
import { aboutScreen } from '../ui/screens/about';
import { characterSelectScreen } from '../ui/screens/characterSelect';
import { creatorScreen } from '../ui/screens/creator';
import { difficultyScreen } from '../ui/screens/difficulty';
import { leaderboardScreen } from '../ui/screens/leaderboard';
import { mainMenuScreen } from '../ui/screens/mainMenu';
import { matchTypeScreen } from '../ui/screens/matchType';
import { preMatchScreen } from '../ui/screens/preMatch';
import { resultsScreen } from '../ui/screens/results';
import { titleScreen } from '../ui/screens/title';
import {
  MissingFighterError,
  randomUnlockedSlot,
  resolveFighters,
  type SelectMode,
  type SelectState,
  slotFighter,
  slotLayout,
} from '../ui/selectModel';
import { Game, type MatchSetup } from './game';
import { buildMatchResult } from './matchResult';
import { createMatchSession, type LiveSession } from './matchSession';
import { type FightBanner, RunFlow } from './runFlow';
import { randomSeed } from './seed';
import { browserStore, loadSave, type SaveStore, writeSave } from './storage';

const HOTSEAT_LABEL = '2 Players';
const PLAYER_ONE = 'Player 1';
const PLAYER_TWO = 'Player 2';
/** Stage slots of the select and pre-match screens, as shares of the half-width from the centre. */
const DUEL_ANCHORS = [-0.25, 0.25] as const;
/** Stage slots on the results screen: winner, then the loser, clear of the text on the left. */
const RESULTS_ANCHORS = [0.16, 0.62] as const;
/** Stage slots of the creator: the preview fighter stands right of the option rows, the other slot is empty. */
const CREATOR_ANCHORS = [0.64, 0.64] as const;

/** Page parts the flow needs. */
export interface FlowElements {
  screens: HTMLElement;
  hud: HTMLElement;
  onWebGlLost(): void;
}

/** Runs the player's trip through the game. */
export class AppFlow {
  readonly game: Game;
  /** The game's sound; open so the dev-only hooks can reach it. */
  readonly audio: AudioManager = new AudioManager();
  private readonly elements: FlowElements;
  private readonly router: Router;
  private readonly store: SaveStore | null = browserStore();
  private save: SaveData;
  private storageAvailable: boolean;
  private stage: PortraitStage | null = null;
  private session: LiveSession | null = null;
  private difficulty: DifficultyId | null = null;
  private matchType: MatchTypeId = 'classic';
  private lastFirstCursor: number | null = null;
  private readonly runs: RunFlow;

  constructor(elements: FlowElements) {
    this.elements = elements;
    this.router = new Router(elements.screens, () => this.audio.play('blip'));
    this.audio.unlockOnFirstGesture(window);
    const loaded = loadSave(this.store);
    this.save = loaded.save;
    this.audio.setVolumes(this.save.options);
    this.storageAvailable = loaded.storageAvailable;
    this.runs = new RunFlow({
      requireDef: (fighterId) => this.requireDef(fighterId),
      showPlain: (screen) => this.showPlain(screen),
      showFight: (setup, banner, onBack) => this.showPreMatch(setup, banner, onBack),
      finishRun: (result, lastOpponentId) => this.finishRun(result, lastOpponentId),
      leave: () => this.showSelect('ai'),
    });
    this.game = new Game({
      frames: {
        request: (callback) => requestAnimationFrame(callback),
        cancel: (handle) => cancelAnimationFrame(handle),
      },
      createSession: (setup) => {
        this.session = createMatchSession(setup, elements.hud);
        return this.session;
      },
      onMatchEnd: (state, setup) => this.finishMatch(state, setup),
      audio: {
        consume: (events) => this.playEvents(events),
        stop: () => this.audio.stopAll(),
      },
    });
  }

  /** Plays the sound of each event of one simulation step. */
  private playEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      const id = sfxForEvent(event);
      if (id !== null) this.audio.play(id);
    }
  }

  /** Starts at the title screen. */
  boot(): void {
    this.showTitle();
  }

  /** The current match's session, for the dev-only hooks. */
  liveSession(): LiveSession | null {
    return this.game.isRunning() ? this.session : null;
  }

  /** The renderer of the live stage, for the dev-only hooks. */
  stageRenderer(): PortraitStage['renderer'] | null {
    return this.stage?.renderer ?? null;
  }

  /** Plays a music track, which does nothing if it is already the one playing. */
  private playTrack(track: TrackId): void {
    this.audio.startMusic(track);
  }

  /** Shows a screen with no live stage. */
  private showPlain(screen: Screen): void {
    this.playTrack('menu');
    this.releaseStage();
    this.router.show(screen);
  }

  /** Shows a screen with the live stage behind its type, creating the stage if needed. */
  private showWithStage(screen: Screen, anchors: readonly [number, number]): void {
    this.playTrack('menu');
    const stage = this.acquireStage();
    stage?.setAnchors(anchors);
    this.router.show(screen);
    stage?.attachTo(screen.node);
  }

  /** Returns the shared stage; without WebGL the menus simply show no fighters. */
  private acquireStage(): PortraitStage | null {
    if (this.stage !== null) return this.stage;
    try {
      this.stage = new PortraitStage();
    } catch (error) {
      if (!(error instanceof WebGlUnavailableError)) throw error;
    }
    return this.stage;
  }

  /** Disposes the shared stage. */
  private releaseStage(): void {
    this.stage?.dispose();
    this.stage = null;
  }

  /** Shows the title. */
  private showTitle(): void {
    this.showPlain(titleScreen(() => this.showMenu()));
  }

  /** Shows the main menu. */
  private showMenu(): void {
    this.showPlain(
      mainMenuScreen(
        {
          versusAi: () => this.showMatchType('ai'),
          twoPlayers: () => this.showMatchType('hotseat'),
          leaderboard: () => this.showLeaderboard(),
          about: () => this.showAbout(),
          back: () => this.showTitle(),
        },
        this.save.approval,
      ),
    );
  }

  /** Shows the match types; hotseat goes straight to select, as it has no difficulty. */
  private showMatchType(mode: SelectMode): void {
    this.showPlain(
      matchTypeScreen({
        mode,
        onPick: (id) => {
          this.matchType = id;
          if (mode === 'ai') this.showDifficulty();
          else this.showSelect(mode);
        },
        onBack: () => this.showMenu(),
      }),
    );
  }

  /** Shows the difficulty ladder. */
  private showDifficulty(): void {
    this.showPlain(
      difficultyScreen(
        (difficulty) => {
          this.difficulty = difficulty;
          this.showSelect('ai');
        },
        () => this.showMatchType('ai'),
      ),
    );
  }

  /** Shows the leaderboard. */
  private showLeaderboard(): void {
    this.showPlain(
      leaderboardScreen(this.save.leaderboard, this.save.customFighters, () => this.showMenu()),
    );
  }

  /** Shows the About screen. */
  private showAbout(): void {
    this.showPlain(aboutScreen(() => this.showMenu()));
  }

  /** Shows character select for a mode, keeping the difficulty already chosen. */
  private showSelect(mode: SelectMode, focusId?: string): void {
    const difficulty = mode === 'ai' ? this.difficulty : null;
    const screen = characterSelectScreen({
      mode,
      soloPick: this.soloPick(),
      matchLabel: this.selectLabel(difficulty),
      save: this.save,
      storageAvailable: this.storageAvailable,
      firstCursor: this.startCursor(focusId),
      preview: (side, fighterId) => this.stage?.show(side, this.defOf(fighterId)),
      buy: (fighterId) => this.buy(fighterId),
      onCreate: () => this.showCreator(mode, null),
      onEdit: (fighterId) => this.showCreator(mode, fighterId),
      onBack: () => (mode === 'ai' ? this.showDifficulty() : this.showMatchType(mode)),
      onComplete: (state) => this.completeSelect(state, difficulty),
    });
    this.showWithStage(screen, DUEL_ANCHORS);
  }

  /** The rival column of a run of fights, where the player picks only their own; null otherwise. */
  private soloPick(): { name: string; line: string } | null {
    if (this.matchType === 'classic') return null;
    const name = this.matchType === 'rally' ? RUMBLE_RIVAL_NAME : TOURNAMENT_RIVAL_NAME;
    return { name, line: MATCH_TYPES[this.matchType].rule };
  }

  /** The words after the select heading. */
  private selectLabel(difficulty: DifficultyId | null): string {
    if (difficulty === null) return HOTSEAT_LABEL;
    const tier = DIFFICULTY_NAMES[difficulty];
    return this.matchType === 'classic' ? tier : `${MATCH_TYPES[this.matchType].name}, ${tier}`;
  }

  /** Moves on from a finished selection: to a run's first step, or to the one match. */
  private completeSelect(state: SelectState, difficulty: DifficultyId | null): void {
    const playerId = slotFighter(state.layout, state.cursors[0]);
    const kind = this.matchType;
    if ((kind === 'rally' || kind === 'tournament') && playerId !== null && difficulty !== null) {
      this.lastFirstCursor = state.cursors[0];
      this.runs.begin(kind, playerId, difficulty);
      return;
    }
    const setup = this.setupFrom(state, difficulty);
    this.showPreMatch(setup, null, () => this.showSelect(setup.mode));
  }

  /** The slot the first cursor starts on: a fighter just saved, the last pick, or a random owned one. */
  private startCursor(focusId?: string): number {
    const focused = focusId === undefined ? -1 : slotLayout(this.save).fighterIds.indexOf(focusId);
    if (focused >= 0) return focused;
    return this.lastFirstCursor ?? randomUnlockedSlot(this.save, randomSeed());
  }

  /** The definition of a roster or saved custom fighter, or null for no fighter. */
  private defOf(fighterId: string | null): FighterDef | null {
    return fighterId === null ? null : resolveFighterDef(this.save.customFighters, fighterId);
  }

  /** The definition of a fighter that must exist. */
  private requireDef(fighterId: string): FighterDef {
    const def = this.defOf(fighterId);
    if (def === null) throw new MissingFighterError(fighterId);
    return def;
  }

  /** Shows the creator for a new fighter, or for one the player made, with a live preview. */
  private showCreator(mode: SelectMode, editingId: string | null): void {
    const editing = this.save.customFighters.find((spec) => spec.id === editingId) ?? null;
    const screen = creatorScreen({
      editing,
      newId: () =>
        newCustomId(
          this.save.customFighters.map((spec) => spec.id),
          randomSeed(),
        ),
      preview: (def) => this.stage?.show(0, def),
      onSave: (spec) => this.saveCustom(mode, spec),
      onDelete: (id) => this.deleteCustom(mode, id),
      onBack: () => this.showSelect(mode, editing?.id),
    });
    this.showWithStage(screen, CREATOR_ANCHORS);
    this.stage?.show(1, null);
  }

  /** Stores a made or edited fighter and returns to select with it under the cursor. */
  private saveCustom(mode: SelectMode, spec: CustomFighterSpec): void {
    const customFighters = saveCustomSpec(this.save.customFighters, spec);
    this.save = { ...this.save, customFighters };
    this.persist();
    this.showSelect(mode, spec.id);
  }

  /** Deletes a made fighter. Its leaderboard entries stay and read as retired. */
  private deleteCustom(mode: SelectMode, id: string): void {
    const customFighters = removeCustomSpec(this.save.customFighters, id);
    this.save = { ...this.save, customFighters };
    this.persist();
    this.lastFirstCursor = null;
    this.showSelect(mode);
  }

  /** Buys a fighter and stores the save. */
  private buy(fighterId: string): { save: SaveData; storageAvailable: boolean } {
    this.save = purchaseUnlock(this.save, fighterId);
    this.persist();
    return { save: this.save, storageAvailable: this.storageAvailable };
  }

  /** Stores the save, and remembers whether that worked. */
  private persist(): void {
    this.storageAvailable = writeSave(this.store, this.save).storageAvailable;
  }

  /** Turns a finished selection into a match setup, with fresh randomness from the app layer. */
  private setupFrom(state: SelectState, difficulty: DifficultyId | null): MatchSetup {
    this.lastFirstCursor = state.cursors[0];
    const fighterIds = resolveFighters(state, randomSeed());
    return {
      mode: state.mode,
      fighterIds,
      defs: [this.requireDef(fighterIds[0]), this.requireDef(fighterIds[1])],
      difficulty,
      seed: randomSeed(),
      arena: MATCH_TYPES[this.matchType].arena,
    };
  }

  /** Shows the moment before the fight, with both fighters on the stage. */
  private showPreMatch(
    setup: MatchSetup,
    banner: FightBanner | null,
    onBack: (() => void) | null,
  ): void {
    const [first, second] = setup.defs;
    const isHotseat = setup.mode === 'hotseat';
    const screen = preMatchScreen({
      sides: [
        { name: first.name, owner: PLAYER_ONE, layout: KEY_LAYOUTS[0] },
        {
          name: second.name,
          owner: isHotseat ? PLAYER_TWO : this.difficultyLabel(setup),
          layout: isHotseat ? KEY_LAYOUTS[1] : null,
        },
      ],
      banner,
      onFight: () => this.startMatch(setup),
      onBack,
    });
    this.showWithStage(screen, DUEL_ANCHORS);
    this.stage?.show(0, first);
    this.stage?.show(1, second);
  }

  /** The name of the AI's difficulty. */
  private difficultyLabel(setup: MatchSetup): string {
    return setup.difficulty === null ? '' : DIFFICULTY_NAMES[setup.difficulty];
  }

  /** Takes down the menus and starts a match. */
  private startMatch(setup: MatchSetup): void {
    this.router.clear();
    this.releaseStage();
    try {
      this.game.start(setup);
      this.playTrack('match');
    } catch (error) {
      if (!(error instanceof WebGlUnavailableError)) throw error;
      this.elements.onWebGlLost();
    }
  }

  /** Starts a match in any arena, for the dev-only hooks; a normal game reaches one through menus. */
  debugStartIn(arena: ArenaId, fighterIds: [string, string]): void {
    this.startMatch({
      mode: 'ai',
      fighterIds,
      defs: [this.requireDef(fighterIds[0]), this.requireDef(fighterIds[1])],
      difficulty: 'panchayat',
      seed: randomSeed(),
      arena,
    });
  }

  /** Awards a finished run, once, because the run flow calls this as it drops the run; shows results. */
  private finishRun(result: RunResult, lastOpponentId: string | null): void {
    const before = this.save;
    this.save = awardRun(before, result);
    this.persist();
    const model = runResultsModel(before, this.save, result);
    const screen = resultsScreen(model, this.storageAvailable, {
      rematch: () => this.runs.begin(result.kind, result.playerFighterId, result.difficulty),
      changeFighter: () => this.showSelect('ai'),
      mainMenu: () => this.showMenu(),
    });
    this.showWithStage(screen, RESULTS_ANCHORS);
    const player = this.requireDef(result.playerFighterId);
    if (result.won || lastOpponentId === null) {
      this.stage?.show(0, player, 'winner');
      this.stage?.show(1, null);
      return;
    }
    this.stage?.show(0, this.requireDef(lastOpponentId), 'winner');
    this.stage?.show(1, player, 'knockedOut');
  }

  /** Hands a fight of a run to the run; any other match is awarded and stored exactly once here. */
  private finishMatch(state: MatchState, setup: MatchSetup): void {
    if (this.runs.isActive()) {
      this.game.stop();
      this.runs.fightEnded(state);
      return;
    }
    const before = this.save;
    const result = buildMatchResult(state, setup);
    this.save = awardMatch(before, result);
    this.persist();
    this.game.stop();
    const names = [setup.defs[0].name, setup.defs[1].name] as const;
    const model = resultsModel({ before, after: this.save, result, state, names });
    const screen = resultsScreen(model, this.storageAvailable, {
      rematch: () => this.startMatch({ ...setup, seed: randomSeed() }),
      changeFighter: () => this.showSelect(setup.mode),
      mainMenu: () => this.showMenu(),
    });
    this.showWithStage(screen, RESULTS_ANCHORS);
    this.showFinalStandings(state, setup);
  }

  /** Stands the winner on the stage and lays the loser flat; a draw leaves both standing. */
  private showFinalStandings(state: MatchState, setup: MatchSetup): void {
    if (state.winner === null) {
      this.stage?.show(0, setup.defs[0]);
      this.stage?.show(1, setup.defs[1]);
      return;
    }
    const loser = state.winner === 0 ? 1 : 0;
    this.stage?.show(0, setup.defs[state.winner], 'winner');
    this.stage?.show(1, setup.defs[loser], 'knockedOut');
  }
}
