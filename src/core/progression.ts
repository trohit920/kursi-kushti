/**
 * Approval points, fighter unlocks, the local leaderboard and save-file sanitising. Everything here is
 * pure: the browser adapter in src/app/storage.ts is the only code that touches storage.
 */

import { DIFFICULTIES, type DifficultyId } from './ai/difficulty';
import { CUSTOM_ID_PATTERN, type CustomFighterSpec, sanitizeCustomList } from './customFighter';
import { FIGHTERS } from './data/fighters';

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKnownFighter(value: unknown): value is string {
  return typeof value === 'string' && Object.hasOwn(FIGHTERS, value);
}

/** True for a roster id or any well-formed custom id, so a leaderboard entry outlives its fighter. */
function isLeaderboardFighter(value: unknown): value is string {
  return isKnownFighter(value) || (typeof value === 'string' && CUSTOM_ID_PATTERN.test(value));
}

function isDifficultyId(value: unknown): value is DifficultyId {
  return typeof value === 'string' && Object.hasOwn(DIFFICULTIES, value);
}

/** Truncates a finite non-negative number to an integer; anything else becomes 0. */
function toCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

/** Keeps a health percent to a whole number in 0..100; anything not finite counts as 0. */
function toHealthPct(value: number): number {
  return Math.min(MAX_HEALTH_PCT, toCount(value));
}

function toVolume(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.trunc(value)));
}

function uniqueKnownIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isKnownFighter))];
}

function parseOptions(value: unknown): Options {
  const raw = isRecord(value) ? value : {};
  return {
    masterVolume: toVolume(raw.masterVolume),
    musicVolume: toVolume(raw.musicVolume),
    sfxVolume: toVolume(raw.sfxVolume),
  };
}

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

function approvalFor(result: MatchResult): number {
  if (result.mode === 'hotseat' || result.difficulty === null) return 0;
  const won = result.playerWon && !result.isDraw;
  return won ? WIN_APPROVAL[result.difficulty] : LOSS_APPROVAL;
}

function isAiWin(result: MatchResult): boolean {
  return result.mode === 'ai' && result.difficulty !== null && result.playerWon && !result.isDraw;
}

function withUnique(list: readonly string[], id: string): string[] {
  return list.includes(id) ? [...list] : [...list, id];
}

/** Applies an AI win: marks the opponent beaten and unlocks them on a high enough difficulty. */
function applyWin(save: SaveData, result: MatchResult, awarded: number): SaveData {
  const difficulty = result.difficulty;
  if (difficulty === null) return save;
  const unlocksOpponent =
    UNLOCKING_DIFFICULTIES.includes(difficulty) &&
    Object.hasOwn(UNLOCK_COSTS, result.opponentFighterId);
  const entry: LeaderboardEntry = {
    fighterId: result.playerFighterId,
    difficulty,
    approval: awarded,
    score:
      awarded + toHealthPct(result.healthPct) + SCORE_PER_ROUND_WON * toCount(result.roundsWon),
  };
  return {
    ...save,
    beaten: isKnownFighter(result.opponentFighterId)
      ? withUnique(save.beaten, result.opponentFighterId)
      : save.beaten,
    unlocked: unlocksOpponent ? withUnique(save.unlocked, result.opponentFighterId) : save.unlocked,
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

/** Buys a locked fighter; a no-op if already unlocked, throws if approval falls short. */
export function purchaseUnlock(save: SaveData, fighterId: string): SaveData {
  if (save.unlocked.includes(fighterId) || !Object.hasOwn(UNLOCK_COSTS, fighterId)) return save;
  const cost = unlockCost(fighterId);
  if (save.approval < cost) throw new NotEnoughApprovalError(fighterId, cost, save.approval);
  return { ...save, approval: save.approval - cost, unlocked: [...save.unlocked, fighterId] };
}
