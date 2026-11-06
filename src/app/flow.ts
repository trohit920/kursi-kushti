/**
 * The whole trip through the game: title, menus, select, match, results and back. It holds the save
 * and the one shared stage, starts and stops the one Game, and shows each screen with what it needs.
 * Screens only report what the player did, so all the navigation is readable here. The 3D half of the
 * game loads after the title has painted, and is then prepared in idle moments.
 */

import { AudioManager } from '../audio/audioManager';
import type { TrackId } from '../audio/music';
import { sfxForEvent } from '../audio/sfxMap';
import type { DifficultyId } from '../core/ai/difficulty';
import { type CustomFighterSpec, newCustomId, resolveFighterDef } from '../core/customFighter';
import { type ArenaId, MATCH_TYPES, type MatchTypeId, rulesOfMatchType } from '../core/matchTypes';
import type { Options, SaveData } from '../core/progression';
import type { FighterDef, GameEvent } from '../core/types';
import { KEY_LAYOUTS } from '../input/keyboard';
import { afterFirstPaint, nextIdleTurn } from '../render/idleTurns';
import { WebGlUnavailableError } from '../render/webglError';
import { ContextNotice } from '../ui/contextNotice';
import { DIFFICULTY_NAMES, RUMBLE_RIVAL_NAME, TOURNAMENT_RIVAL_NAME } from '../ui/copy';
import { Router, type Screen } from '../ui/router';
import { aboutScreen } from '../ui/screens/about';
import { characterSelectScreen } from '../ui/screens/characterSelect';
import { creatorScreen } from '../ui/screens/creator';
import { difficultyScreen } from '../ui/screens/difficulty';
import { leaderboardScreen } from '../ui/screens/leaderboard';
import { mainMenuScreen } from '../ui/screens/mainMenu';
import { matchTypeScreen } from '../ui/screens/matchType';
import { optionsScreen } from '../ui/screens/options';
import { preMatchScreen } from '../ui/screens/preMatch';
import { recoveryScreen } from '../ui/screens/recovery';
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
import { touchMode } from '../ui/touchMode';
import { wireDevices } from './deviceWiring';
import { failureSentence } from './failure';
import { Game, type LoopPart, type MatchSetup } from './game';
import { loadRuntime, runtimeIfLoaded } from './lazyRuntime';
import type { LiveSession } from './matchSession';
import { MatchStarter } from './matchStarter';
import { PauseFlow } from './pauseFlow';
import { hotseatGate } from './preMatchGate';
import { ResultsFlow } from './resultsFlow';
import { type FightBanner, RunFlow } from './runFlow';
import { SaveKeeper } from './saveKeeper';
import { randomSeed } from './seed';
import { StageSlot, type StageView } from './stageSlot';
import { browserStore } from './storage';

const HOTSEAT_LABEL = '2 Players';
const PLAYER_ONE = 'Player 1';
const PLAYER_TWO = 'Player 2';
/** Stage slots of the select and pre-match screens, as shares of the half-width from the centre. */
const DUEL_ANCHORS = [-0.25, 0.25] as const;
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
  private readonly keeper: SaveKeeper = new SaveKeeper(browserStore());
  private readonly stage = new StageSlot();
  private readonly starter: MatchStarter;
  private readonly contextNotice = new ContextNotice();
  private prewarm: { stop(): Promise<void> } | null = null;
  private session: LiveSession | null = null;
  private difficulty: DifficultyId | null = null;
  private matchType: MatchTypeId = 'classic';
  private lastFirstCursor: number | null = null;
  private readonly runs: RunFlow;
  private readonly pause: PauseFlow;
  private readonly results: ResultsFlow;

  constructor(elements: FlowElements) {
    this.elements = elements;
    this.router = new Router(
      elements.screens,
      () => this.audio.play('blip'),
      (event) => this.pause.onMatchKey(event),
    );
    this.audio.unlockOnFirstGesture(window);
    this.audio.setVolumes(this.keeper.save.options);
    this.runs = new RunFlow({
      requireDef: (fighterId) => this.requireDef(fighterId),
      showPlain: (screen) => this.showPlain(screen),
      showFight: (setup, banner, onBack) => this.showPreMatch(setup, banner, onBack),
      finishRun: (result, lastOpponentId) => this.results.finishRun(result, lastOpponentId),
      leave: () => this.showSelect('ai'),
    });
    this.game = new Game({
      frames: {
        request: (callback) => requestAnimationFrame(callback),
        cancel: (handle) => cancelAnimationFrame(handle),
      },
      createSession: () => {
        this.session = this.starter.takeSession();
        return this.session;
      },
      onMatchEnd: (state, setup) => this.results.finishMatch(state, setup),
      audio: {
        consume: (events) => this.playEvents(events),
        stop: () => this.audio.stopAll(),
      },
      onCrash: (part, cause) => this.matchCrashed(part, cause),
    });
    this.results = new ResultsFlow(this.keeper, this.runs, this.game, {
      requireDef: (fighterId) => this.requireDef(fighterId),
      showWithStage: (screen, anchors) => this.showWithStage(screen, anchors),
      startMatch: (setup) => this.startMatch(setup),
      showSelect: (mode) => this.showSelect(mode),
      showMenu: () => this.showMenu(),
    });
    this.pause = new PauseFlow({
      game: this.game,
      audio: this.audio,
      router: this.router,
      runs: this.runs,
      showOptions: (onBack) => this.showOptions(onBack, true),
      goToMenu: () => this.showMenu(),
    });
    this.starter = new MatchStarter({
      hudRoot: elements.hud,
      onPause: () => this.pause.request('toggle'),
      beforePrepare: () => this.prewarm?.stop() ?? Promise.resolve(),
      begin: (setup) => this.beginMatch(setup),
      failed: (error) => this.startFailed(error),
      showOverlay: (screen) => this.router.show(screen),
      hideOverlay: () => this.router.clear(),
    });
    document.addEventListener('visibilitychange', () => this.pause.onVisibility(document.hidden));
    wireDevices({ game: this.game, pause: this.pause });
  }

  /** The save as it is now. */
  private get save(): SaveData {
    return this.keeper.save;
  }

  /** Plays the sound of each event of one simulation step. */
  private playEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      const id = sfxForEvent(event);
      if (id !== null) this.audio.play(id);
    }
  }

  /** Starts at the title screen and loads the rest once it has painted. */
  boot(): void {
    this.showTitle();
    this.loadAhead().catch((error: unknown) => {
      console.warn('Loading ahead failed; the first fight will try again.', error);
    });
  }

  /** Loads the 3D half and prepares it, a step per idle turn, all after the title is on screen. */
  private async loadAhead(): Promise<void> {
    await afterFirstPaint();
    await nextIdleTurn();
    const runtime = await loadRuntime();
    runtime.watchContext({
      lost: () => this.onContextLost(),
      restored: () => this.onContextRestored(),
    });
    await nextIdleTurn();
    try {
      runtime.pageRenderer();
    } catch (error) {
      this.startFailed(error);
      return;
    }
    await nextIdleTurn();
    this.audio.prepareAhead();
    this.prewarm = runtime.startPrewarm();
  }

  /** The browser took the graphics: pause any match and say so plainly. */
  private onContextLost(): void {
    this.router.setInputEnabled(false);
    this.pause.request('hide');
    this.contextNotice.show();
  }

  /** The graphics are back and the views have recovered; a paused match waits on its menu. */
  private onContextRestored(): void {
    this.router.setInputEnabled(true);
    this.contextNotice.hide();
  }

  /** The current match's session, for the dev-only hooks. */
  liveSession(): LiveSession | null {
    return this.game.isRunning() ? this.session : null;
  }

  /** The page's renderer once the 3D half has loaded, for the dev-only hooks. */
  pageRenderer(): ReturnType<
    NonNullable<ReturnType<typeof runtimeIfLoaded>>['pageRenderer']
  > | null {
    return runtimeIfLoaded()?.pageRenderer() ?? null;
  }

  /** Plays a music track, which does nothing if it is already the one playing. */
  private playTrack(track: TrackId): void {
    this.audio.startMusic(track);
  }

  /** Shows a screen with no live stage. */
  private showPlain(screen: Screen): void {
    this.playTrack('menu');
    this.starter.cancel();
    this.stage.release();
    this.router.show(screen);
  }

  /** Shows a screen with the live stage behind its type. */
  private showWithStage(screen: Screen, anchors: readonly [number, number]): StageView {
    this.playTrack('menu');
    this.starter.cancel();
    this.stage.acquire(anchors);
    this.router.show(screen);
    this.stage.attachTo(screen.node);
    return this.stage;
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
          options: () => this.showOptions(() => this.showMenu(), false),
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

  /** Shows the Options screen; over a paused match it leaves the match and the music alone. */
  private showOptions(onBack: () => void, overMatch: boolean): void {
    const screen = optionsScreen({
      options: this.save.options,
      touch: touchMode().isTouch(),
      overMatch,
      onChange: (options) => this.applyOptions(options),
      onPreview: () => this.audio.play('hitLight'),
      onBack,
    });
    if (overMatch) this.router.show(screen);
    else this.showPlain(screen);
  }

  /** Stores new volumes and applies them to the sound straight away. */
  private applyOptions(options: Options): void {
    this.keeper.setOptions(options);
    this.audio.setVolumes(options);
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
      storageAvailable: this.keeper.storageAvailable,
      firstCursor: this.startCursor(focusId),
      preview: (side, fighterId) => this.stage.show(side, this.defOf(fighterId)),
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
    if (this.matchType !== 'rally' && this.matchType !== 'tournament') return null;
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
    this.showPreMatch(setup, this.ruleBanner(), () => this.showSelect(setup.mode));
  }

  /** The heading before a mode's fight: its name and its rule; classic needs none. */
  private ruleBanner(): FightBanner | null {
    if (rulesOfMatchType(this.matchType) === 'classic') return null;
    const { name, rule } = MATCH_TYPES[this.matchType];
    return { title: name, note: rule };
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
      preview: (def) => this.stage.show(0, def),
      onSave: (spec) => this.saveCustom(mode, spec),
      onDelete: (id) => this.deleteCustom(mode, id),
      onBack: () => this.showSelect(mode, editing?.id),
    });
    this.showWithStage(screen, CREATOR_ANCHORS);
    this.stage.show(1, null);
  }

  /** Stores a made or edited fighter and returns to select with it under the cursor. */
  private saveCustom(mode: SelectMode, spec: CustomFighterSpec): void {
    this.keeper.saveCustom(spec);
    this.showSelect(mode, spec.id);
  }

  /** Deletes a made fighter. Its leaderboard entries stay and read as retired. */
  private deleteCustom(mode: SelectMode, id: string): void {
    this.keeper.deleteCustom(id);
    this.lastFirstCursor = null;
    this.showSelect(mode);
  }

  /** Buys a fighter and stores the save. */
  private buy(fighterId: string): { save: SaveData; storageAvailable: boolean } {
    this.keeper.buy(fighterId);
    return { save: this.save, storageAvailable: this.keeper.storageAvailable };
  }

  /** Turns a finished selection into a match setup, with fresh randomness from the app layer. */
  private setupFrom(state: SelectState, difficulty: DifficultyId | null): MatchSetup {
    this.lastFirstCursor = state.cursors[0];
    const fighterIds = resolveFighters(state, randomSeed());
    const rules = rulesOfMatchType(this.matchType);
    return {
      mode: state.mode,
      fighterIds,
      defs: [this.requireDef(fighterIds[0]), this.requireDef(fighterIds[1])],
      difficulty,
      seed: randomSeed(),
      arena: MATCH_TYPES[this.matchType].arena,
      rules,
      introLabel: rules === 'classic' ? null : MATCH_TYPES[this.matchType].name,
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
      gate: isHotseat ? hotseatGate() : undefined,
    });
    this.showWithStage(screen, DUEL_ANCHORS);
    this.stage.show(0, first);
    this.stage.show(1, second);
  }

  /** The name of the AI's difficulty. */
  private difficultyLabel(setup: MatchSetup): string {
    return setup.difficulty === null ? '' : DIFFICULTY_NAMES[setup.difficulty];
  }

  /** Takes down the menus and gets a match ready; it begins when it can draw at once. */
  private startMatch(setup: MatchSetup): void {
    this.router.clear();
    this.stage.release();
    this.pause.reset();
    this.starter.start(setup);
  }

  /** The match is ready: the game runs from the next frame. */
  private beginMatch(setup: MatchSetup): void {
    try {
      this.game.start(setup);
      this.playTrack('match');
      if (document.hidden || runtimeIfLoaded()?.contextIsLost() === true) {
        this.pause.request('hide');
      }
    } catch (error) {
      this.startFailed(error);
    }
  }

  /** A match could not start: without WebGL say that, or else name what failed. */
  private startFailed(error: unknown): void {
    if (error instanceof WebGlUnavailableError) {
      this.elements.onWebGlLost();
      return;
    }
    console.error(error);
    this.showRecovery(failureSentence('start', error));
  }

  /** A frame threw and the match was stopped: say which part failed rather than freezing. */
  private matchCrashed(part: LoopPart, cause: unknown): void {
    console.error(cause);
    this.pause.reset();
    this.showRecovery(failureSentence(part, cause));
  }

  /** Shows a plain screen naming what failed, with the way back to the menu. */
  private showRecovery(sentence: string): void {
    this.showPlain(recoveryScreen(sentence, () => this.showMenu()));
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
}
