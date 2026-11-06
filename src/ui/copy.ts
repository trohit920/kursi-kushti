/**
 * Player-facing words that are not fighter data: difficulty names and one-liners, result lines and
 * the storage note. Everything is short, aimed at public political habits, and in one file so the
 * content guardrails can be checked at a glance.
 */

import type { DifficultyId } from '../core/ai/difficulty';

/** Difficulties from easiest to hardest, in menu order. */
export const DIFFICULTY_ORDER: readonly DifficultyId[] = ['panchayat', 'mla', 'cm', 'pm'];

/** Display name of each difficulty. */
export const DIFFICULTY_NAMES: Readonly<Record<DifficultyId, string>> = {
  panchayat: 'Panchayat',
  mla: 'MLA',
  cm: 'CM',
  pm: 'PM',
};

/** One-liner beside each difficulty. */
export const DIFFICULTY_QUIPS: Readonly<Record<DifficultyId, string>> = {
  panchayat: 'Mostly about a drain.',
  mla: 'Will return your call. Eventually.',
  cm: 'Has a convoy.',
  pm: 'Has a bigger convoy.',
};

/** Result lines by how the match went. */
export const RESULT_QUIPS = {
  sweep: 'Landslide.',
  close: 'Recount pending.',
  loss: 'Deposit forfeited.',
  draw: 'Hung assembly.',
} as const;

/** Shown when the save could not be read or written. */
export const STORAGE_BLOCKED_NOTE = 'Progress cannot be saved: browser storage is blocked.';

/** The one line on the About screen saying what this game is. */
export const ABOUT_LINE =
  'A parody arena brawler about rallies, yatras, slideshows and press conferences.';

/** The disclaimer; index.html carries the same text in the page footer, and a test keeps them equal. */
export const DISCLAIMER =
  'Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game.';

/** Heading of the difficulty screen. */
export const DIFFICULTY_HEADING = 'Pick your opposition';

/** Heading of the leaderboard screen. */
export const LEADERBOARD_HEADING = 'Leaderboard';

/** Heading words of the character select, for the first and second pick. */
export const SELECT_HEADING_FIRST = 'Choose your neta';
export const SELECT_HEADING_SECOND = 'Choose your rival';

/** Shown on an empty leaderboard. */
export const LEADERBOARD_EMPTY = 'No mandate yet. Win a match.';

/** Shown on results in place of points, in a two-player match. */
export const HOTSEAT_NO_POINTS = 'Friendly match. No Approval changes hands.';

/** Shown on the leaderboard for a custom fighter that has since been deleted. */
export const RETIRED_FIGHTER = 'Retired';

/** Shown beside a random AI opponent. */
export const RANDOM_OPPONENT_NAME = 'Random';
export const RANDOM_OPPONENT_LINE = 'High command will decide.';
