/**
 * Player-facing words that are not fighter data: difficulty names and one-liners, result lines and
 * the storage note. Everything is short, aimed at public political habits, and in one file so the
 * content guardrails can be checked at a glance.
 */

import { DIFFICULTY_LADDER, type DifficultyId } from '../core/ai/difficulty';
import { RUMBLE_OPPONENTS } from '../core/rumble';
import { BRACKET_ROUNDS } from '../core/tournament';

/** Difficulties from easiest to hardest, in menu order. */
export const DIFFICULTY_ORDER: readonly DifficultyId[] = DIFFICULTY_LADDER;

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

/** Credit for the 3D fighter models, as the Stability AI Community License asks. */
export const MODEL_CREDIT_LINE =
  "3D fighter models made with Stability AI's SF3D. Powered by Stability AI.";

/** The lines of the loading screen, taken in turn. */
export const LOADING_LINES: readonly string[] = [
  'Setting out the folding chairs.',
  'Testing the microphone. Testing. Testing.',
  'Counting the votes. Then counting them again.',
  'Waking up the crowd.',
  'Rehearsing the promises.',
];

/** What the notice says while the browser has taken the graphics away. */
export const CONTEXT_LOST_LINE =
  'The browser has paused the graphics. Waiting for them to come back. Your match is safe.';

/** What the strip over the menus says meanwhile, with no match to speak of. */
export const CONTEXT_LOST_MENU_LINE =
  'The browser has paused the graphics. The fighters will be back when they return.';

/** The way on if the graphics never come back, or the game's files did not load. */
export const RELOAD_LABEL = 'Reload the game';

/** The disclaimer; index.html carries the same text in the page footer, and a test keeps them equal. */
/** The game's name, in English and in Devanagari. */
export const GAME_NAME = 'Kursi Kushti';
export const GAME_NAME_HINDI = 'कुर्सी कुश्ती';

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

/** Heading of the match type screen. */
export const MATCH_TYPE_HEADING = 'Pick your battle';

/** Tags on a match type that cannot be started. */
export const MATCH_TYPE_TAGS = {
  onePlayerOnly: '1 player only',
} as const;

/** Said after a type's name when a blocked match type is pressed. */
export const MATCH_TYPE_BLOCKED_LINES = {
  onePlayerOnly: 'is one player only for now. Try Versus AI.',
} as const;

/** Names of the bracket's columns. */
export const BRACKET_ROUND_NAMES: readonly string[] = ['Quarter-finals', 'Semi-finals', 'Final'];
/** Names of one match of each round. */
export const BRACKET_STAGE_NAMES: readonly string[] = ['Quarter-final', 'Semi-final', 'Final'];

/** Bracket screen button words. */
export const BRACKET_FIGHT_LABEL = 'To the ring';
export const BRACKET_RESULTS_LABEL = 'Results';
/** Shown when a tournament match ended level. */
export const BRACKET_RECOUNT_LINE = 'Hung result. Recount ordered: fight it again.';

/** Rival column of the select screen in a run of fights. */
export const RUMBLE_RIVAL_NAME = 'Five rivals';
export const TOURNAMENT_RIVAL_NAME = 'Seven rivals';

/** Headlines of a finished run. */
export const RUN_HEADLINES = {
  rallyWon: 'Rally cleared!',
  rallyLost: 'Rally over',
  tournamentWon: 'Champion!',
  tournamentLost: 'Knocked out',
} as const;

/** The title of one rumble fight, on its way in and above the fighters. */
export function rumbleBanner(fight: number, total: number): string {
  return `Fight ${fight} of ${total}`;
}

/** The line before a rumble fight: how much the player has left after the heal. */
export function rumbleTankLine(percent: number): string {
  return `Patched up. ${percent}% left in the tank.`;
}

/** The heading of the bracket: the next match, or the run's end. */
export function bracketHeading(nextLabel: string | null): string {
  return nextLabel ?? 'Tournament over';
}

/** The score line of a finished run. */
export function runScoreLine(kind: 'rally' | 'tournament', beaten: number): string {
  return kind === 'rally'
    ? `${beaten} of ${RUMBLE_OPPONENTS} rivals beaten.`
    : `${beaten} of ${BRACKET_ROUNDS} matches won.`;
}

/** The title of a double KO in No Man Standing. */
export const NO_MAN_STANDING_TITLE = 'No man standing';

/** Status line of a fighter outside the safe floor. */
export const OUTSIDE_LINE = 'Outside the line!';

/** Names of the items a fighter can carry. */
export const ITEM_LABELS = { chair: 'Chair', ladder: 'Ladder' } as const;

/** Over a count: the call to get up, and the fall that cannot be beaten. */
export const COUNT_MASH_LABEL = 'MASH!';
export const COUNT_FINAL_LABEL = 'FINAL COUNT';

/** Status line of how many falls a fighter has taken. */
export function fallsLine(falls: number, limit: number): string {
  return `Falls ${Math.min(falls, limit)} of ${limit}`;
}

/** The line across the top before the floor shrinks. */
export function shrinkBanner(seconds: number): string {
  return `Floor shrinks in ${seconds}`;
}

/** Pause menu words. */
export const PAUSE_HEADING = 'Paused';
export const PAUSE_NOTE = 'Quitting a match earns no Approval.';
export const PAUSE_RESUME_LABEL = 'Resume';
export const PAUSE_OPTIONS_LABEL = 'Options';
export const PAUSE_QUIT_LABEL = 'Quit to menu';

/** The extra step before a quit that would end a Rally Rumble or Tournament. */
export const QUIT_RUN_HEADING = 'Quit this run?';
export const QUIT_RUN_LINE = 'The run ends now and earns no Approval.';
export const QUIT_RUN_KEEP_LABEL = 'Keep fighting';
export const QUIT_RUN_CONFIRM_LABEL = 'Quit run';

/** Options screen words. */
export const OPTIONS_HEADING = 'Options';
export const OPTIONS_VOLUME_HEADING = 'Volume';
export const OPTIONS_CONTROLS_HEADING = 'Controls';

/** What each player reads before a 2 Players fight on touch. */
export const TWO_PLAYER_TOUCH_LINES = [
  'Left half of the screen is yours: stick and buttons.',
  'Right half of the screen is yours: stick and buttons.',
] as const;

/** The note a phone held upright gets once. */
export const LANDSCAPE_HINT_LINE = 'Turn sideways for a bigger view';

/** What the title asks for, by what the player has to press with. */
export const PROMPT_KEYS = 'Press any key';
export const PROMPT_TAP = 'Tap to start';

/** Recovery screen words, for a match that could not start or stopped part-way. */
export const RECOVERY_HEADING = 'Something went wrong';
export const RECOVERY_BACK_LABEL = 'Back to menu';
