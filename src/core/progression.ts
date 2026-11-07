/**
 * Approval points, fighter unlocks, the local leaderboard and save-file sanitising. Everything here is
 * pure: the browser adapter in src/app/storage.ts is the only code that touches storage.
 */

import { DIFFICULTIES, type DifficultyId } from './ai/difficulty';
import { CUSTOM_ID_PATTERN, type CustomFighterSpec, sanitizeCustomList } from './customFighter';
import { FIGHTERS } from './data/fighters';
import type { RulesKind } from './modes/modeTypes';

export const SAVE_VERSION = 3;
/** Oldest save version that still upgrades; its unknown fighter ids are dropped and it holds no custom fighters. */
const OLDEST_UPGRADABLE_VERSION = 1;
export const LEADERBOARD_MAX = 10;
export const DEFAULT_VOLUME = 80;
export const MIN_VOLUME = 0;
export const MAX_VOLUME = 100;
/** Approval awarded for any non-winning AI match. */
export const LOSS_APPROVAL = 10;
/** Score bonus per round won, added to approval and health percent. */
export const SCORE_PER_ROUND_WON = 25;
/** Most a final health percent can add to a score. */
const MAX_HEALTH_PCT = 100;
/** The most approval or score a save may hold, so a hand-edited save cannot print as 1e+308. */
export const MAX_STORED_COUNT = 999_999_999;

/** Fighters available from the first launch. */
export const STARTER_FIGHTER_IDS: readonly string[] = [
  'mody',
  'rahool',
  'kejri',
  'akhil',
  'cockroach',
  'maya',
];

/** Approval awarded for an AI win, by difficulty. */
export const WIN_APPROVAL: Readonly<Record<DifficultyId, number>> = {
  panchayat: 50,
  mla: 100,
  cm: 200,
  pm: 400,
};

/** Approval cost to buy each lockable fighter. */
export const UNLOCK_COSTS: Readonly<Record<string, number>> = {
  shaw: 300,
  gavel: 300,
  tez: 300,
  palti: 300,
  cyber: 500,
  ribbon: 500,
  camera: 500,
  anna: 500,
};

/** Extra approval for winning under each set of rules, in percent; Last Man is the longest fight. */
const RULES_BONUS_PCT: Readonly<Record<RulesKind, number>> = {
  classic: 0,
  lastman: 50,
  nomans: 20,
  tlc: 20,
};
const WHOLE_PCT = 100;

/** A rumble rival pays a win on its tier divided by this. */
const RUMBLE_RIVAL_DIVISOR = 2;
/** The tournament champion's bonus, in wins on the picked tier; a rumble's win bonus is one. */
const CHAMPION_BONUS_WINS = 2;

/** Difficulties at which beating a locked fighter unlocks them. */
const UNLOCKING_DIFFICULTIES: readonly DifficultyId[] = ['cm', 'pm'];

export interface Options {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
}

export interface LeaderboardEntry {
  fighterId: string;
  difficulty: DifficultyId;
  approval: number;
  score: number;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  approval: number;
  unlocked: string[];
  beaten: string[];
  leaderboard: LeaderboardEntry[];
  options: Options;
  /** Fighters the player made; always unlocked, and never drawn as a random opponent. */
  customFighters: CustomFighterSpec[];
}

export interface MatchResult {
  mode: 'ai' | 'hotseat';
  playerFighterId: string;
  opponentFighterId: string;
  difficulty: DifficultyId | null;
  playerWon: boolean;
  isDraw: boolean;
  healthPct: number;
  roundsWon: number;
  /** The rules it was fought under; absent means classic. */
  rules?: RulesKind;
}

/** A rival beaten in a run of fights, and the tier it happened on. */
export interface BeatenOpponent {
  fighterId: string;
  difficulty: DifficultyId;
}

/** How a finished Rally Rumble or Tournament scores, awarded once per run. */
export interface RunResult {
  kind: 'rally' | 'tournament';
  playerFighterId: string;
  difficulty: DifficultyId;
  won: boolean;
  beaten: BeatenOpponent[];
  healthPct: number;
}

/** Raised when a purchase costs more approval than the save holds. */
export class NotEnoughApprovalError extends Error {
  constructor(fighterId: string, cost: number, approval: number) {
    super(`Unlocking ${fighterId} costs ${cost} approval but only ${approval} is available`);
    this.name = 'NotEnoughApprovalError';
  }
}

/** Returns a fresh save with starters unlocked and default volumes. */
export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    approval: 0,
    unlocked: [...STARTER_FIGHTER_IDS],
    beaten: [],
    leaderboard: [],
    options: {
      masterVolume: DEFAULT_VOLUME,
      musicVolume: DEFAULT_VOLUME,
      sfxVolume: DEFAULT_VOLUME,
    },
    customFighters: [],
  };
}

/** Returns the approval cost to unlock a fighter, or 0 for fighters that need no purchase. */
export function unlockCost(fighterId: string): number {
  return UNLOCK_COSTS[fighterId] ?? 0;
}

/** True for a plain object: not null, not an array. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for the id of a roster fighter. */
function isKnownFighter(value: unknown): value is string {
  return typeof value === 'string' && Object.hasOwn(FIGHTERS, value);
}

/** True for a roster id or any well-formed custom id, so a leaderboard entry outlives its fighter. */
function isLeaderboardFighter(value: unknown): value is string {
  return isKnownFighter(value) || (typeof value === 'string' && CUSTOM_ID_PATTERN.test(value));
}

/** True for a known difficulty id. */
function isDifficultyId(value: unknown): value is DifficultyId {
  return typeof value === 'string' && Object.hasOwn(DIFFICULTIES, value);
}

/** Truncates a finite non-negative number to a whole number up to MAX_STORED_COUNT; anything else becomes 0. */
function toCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(MAX_STORED_COUNT, Math.trunc(value))
    : 0;
}

/** Keeps a health percent to a whole number in 0..100; anything not finite counts as 0. */
function toHealthPct(value: number): number {
  return Math.min(MAX_HEALTH_PCT, toCount(value));
}

/** Reads a stored volume as a whole number within the allowed range, or the default. */
function toVolume(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.trunc(value)));
}

/** Keeps the roster ids of a stored list, once each, in order; anything else gives an empty list. */
function uniqueKnownIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isKnownFighter))];
}

/** Reads stored options, filling anything missing or invalid with the defaults. */
function parseOptions(value: unknown): Options {
  const raw = isRecord(value) ? value : {};
  return {
    masterVolume: toVolume(raw.masterVolume),
    musicVolume: toVolume(raw.musicVolume),
    sfxVolume: toVolume(raw.sfxVolume),
  };
}

/** Reads one stored leaderboard entry, or null if it is malformed. */
function parseEntry(value: unknown): LeaderboardEntry | null {
  if (!isRecord(value) || !isLeaderboardFighter(value.fighterId)) return null;
  if (!isDifficultyId(value.difficulty)) {
    return null;
  }
  return {
    fighterId: value.fighterId,
    difficulty: value.difficulty,
    approval: toCount(value.approval),
    score: toCount(value.score),
  };
}

/** Sorts by score descending (stable, so earlier entries win ties) and keeps the top entries. */
function topEntries(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => b.score - a.score).slice(0, LEADERBOARD_MAX);
}

/** Reads the stored leaderboard: valid entries only, best first, capped. */
function parseLeaderboard(value: unknown): LeaderboardEntry[] {
  if (!Array.isArray(value)) return [];
  const entries = value
    .map(parseEntry)
    .filter((entry): entry is LeaderboardEntry => entry !== null);
  return topEntries(entries);
}

/** True for the current save version and every older one that can still be upgraded. */
function isUpgradableVersion(version: unknown): boolean {
  return (
    typeof version === 'number' && version >= OLDEST_UPGRADABLE_VERSION && version <= SAVE_VERSION
  );
}

/** Parses stored text into a sanitised save; never throws and falls back to defaults. */
export function parseSave(raw: string | null): SaveData {
  if (raw === null) return defaultSave();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return defaultSave();
  }
  if (!isRecord(parsed) || !isUpgradableVersion(parsed.version)) return defaultSave();
  const starters = new Set(STARTER_FIGHTER_IDS);
  const extraUnlocked = uniqueKnownIds(parsed.unlocked).filter((id) => !starters.has(id));
  return {
    version: SAVE_VERSION,
    approval: toCount(parsed.approval),
    unlocked: [...STARTER_FIGHTER_IDS, ...extraUnlocked],
    beaten: uniqueKnownIds(parsed.beaten),
    leaderboard: parseLeaderboard(parsed.leaderboard),
    options: parseOptions(parsed.options),
    customFighters: sanitizeCustomList(parsed.customFighters),
  };
}

/** Approval a finished match earns: nothing in hotseat, a small sum for a loss, a tiered sum for a win. */
function approvalFor(result: MatchResult): number {
  if (result.mode === 'hotseat' || result.difficulty === null) return 0;
  const won = result.playerWon && !result.isDraw;
  if (!won) return LOSS_APPROVAL;
  const bonusPct = RULES_BONUS_PCT[result.rules ?? 'classic'];
  return Math.trunc((WIN_APPROVAL[result.difficulty] * (WHOLE_PCT + bonusPct)) / WHOLE_PCT);
}

/** True when the player beat the AI outright, which is what unlocks and the leaderboard count. */
function isAiWin(result: MatchResult): boolean {
  return result.mode === 'ai' && result.difficulty !== null && result.playerWon && !result.isDraw;
}

/** Returns the list with an id added at the end unless it is already there. */
function withUnique(list: readonly string[], id: string): string[] {
  return list.includes(id) ? [...list] : [...list, id];
}

/** Marks a rival beaten and unlocks them when the tier was high enough. */
function applyBeaten(save: SaveData, fighterId: string, difficulty: DifficultyId): SaveData {
  const unlocksOpponent =
    UNLOCKING_DIFFICULTIES.includes(difficulty) && Object.hasOwn(UNLOCK_COSTS, fighterId);
  return {
    ...save,
    beaten: isKnownFighter(fighterId) ? withUnique(save.beaten, fighterId) : save.beaten,
    unlocked: unlocksOpponent ? withUnique(save.unlocked, fighterId) : save.unlocked,
  };
}

/** Applies an AI win: marks the opponent beaten and unlocks them on a high enough difficulty. */
function applyWin(save: SaveData, result: MatchResult, awarded: number): SaveData {
  const difficulty = result.difficulty;
  if (difficulty === null) return save;
  const entry: LeaderboardEntry = {
    fighterId: result.playerFighterId,
    difficulty,
    approval: awarded,
    score:
      awarded + toHealthPct(result.healthPct) + SCORE_PER_ROUND_WON * toCount(result.roundsWon),
  };
  return {
    ...applyBeaten(save, result.opponentFighterId, difficulty),
    leaderboard: topEntries([...save.leaderboard, entry]),
  };
}

/** Returns a new save with the match's approval, unlocks and leaderboard entry applied. */
export function awardMatch(save: SaveData, result: MatchResult): SaveData {
  if (result.mode === 'hotseat') return save;
  const awarded = approvalFor(result);
  const credited: SaveData = { ...save, approval: save.approval + awarded };
  return isAiWin(result) ? applyWin(credited, result, awarded) : credited;
}

/** Approval of one rival beaten in a run. */
function rivalApproval(kind: RunResult['kind'], difficulty: DifficultyId): number {
  const win = WIN_APPROVAL[difficulty];
  return kind === 'rally' ? Math.trunc(win / RUMBLE_RIVAL_DIVISOR) : win;
}

/** Approval of a finished run: each rival beaten, then the bonus for winning or the consolation. */
export function runApproval(result: RunResult): number {
  const rivals = result.beaten.reduce(
    (total, entry) => total + rivalApproval(result.kind, entry.difficulty),
    0,
  );
  if (!result.won) return rivals + LOSS_APPROVAL;
  const bonusWins = result.kind === 'rally' ? 1 : CHAMPION_BONUS_WINS;
  return rivals + bonusWins * WIN_APPROVAL[result.difficulty];
}

/** Returns a new save with a finished run's approval, unlocks and, for a win, one leaderboard entry. */
export function awardRun(save: SaveData, result: RunResult): SaveData {
  const awarded = runApproval(result);
  const credited = result.beaten.reduce(
    (current, entry) => applyBeaten(current, entry.fighterId, entry.difficulty),
    { ...save, approval: save.approval + awarded },
  );
  if (!result.won) return credited;
  const entry: LeaderboardEntry = {
    fighterId: result.playerFighterId,
    difficulty: result.difficulty,
    approval: awarded,
    score: awarded + toHealthPct(result.healthPct) + SCORE_PER_ROUND_WON * result.beaten.length,
  };
  return { ...credited, leaderboard: topEntries([...credited.leaderboard, entry]) };
}

/** Buys a locked fighter; a no-op if already unlocked, throws if approval falls short. */
export function purchaseUnlock(save: SaveData, fighterId: string): SaveData {
  if (save.unlocked.includes(fighterId) || !Object.hasOwn(UNLOCK_COSTS, fighterId)) return save;
  const cost = unlockCost(fighterId);
  if (save.approval < cost) throw new NotEnoughApprovalError(fighterId, cost, save.approval);
  return { ...save, approval: save.approval - cost, unlocked: [...save.unlocked, fighterId] };
}
