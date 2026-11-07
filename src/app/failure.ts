/**
 * Turns a failure into one plain sentence for the recovery screen: what was happening, and the cause
 * in words. Raw error text is never shown, because it can carry driver or file details.
 */

/** What the app was doing when it failed: starting up, starting a match, or a part of a running one. */
export type FailureStage =
  | 'boot'
  | 'start'
  | 'simulation'
  | 'effects and sound'
  | 'drawing'
  | 'match end';

/** Plain causes for the errors the app throws itself, by error name. */
const KNOWN_CAUSES: Readonly<Record<string, string>> = {
  MissingFighterError: 'a chosen fighter could not be found',
  MissingDifficultyError: 'no difficulty was chosen',
  MissingPageElementError: 'part of the page is missing',
  ShaderLinkError: 'a graphics shader did not build on this device',
  MatchStartTimeoutError: 'getting the match ready took too long',
  RuntimeLoadError:
    'the game files did not arrive, which is usually the connection, so press Reload to try again',
  RuntimeUnsupportedError:
    'this browser is too old to read the game files; it needs Safari on iOS 15 or later, or Chrome, Firefox or Edge from 2021 or later; if this browser is recent, press Reload',
};
const UNKNOWN_CAUSE = 'an unexpected error occurred';

/** The cause in words: a known one by name, otherwise the error's class name, otherwise unknown. */
export function plainCause(error: unknown): string {
  if (!(error instanceof Error)) return UNKNOWN_CAUSE;
  return KNOWN_CAUSES[error.name] ?? `${UNKNOWN_CAUSE} (${error.name})`;
}

/** One sentence naming the stage that failed and why. */
export function failureSentence(stage: FailureStage, error: unknown): string {
  const cause = plainCause(error);
  if (stage === 'boot') return `The game could not start: ${cause}.`;
  if (stage === 'start') return `The match could not start: ${cause}.`;
  return `The match stopped because the ${stage} failed: ${cause}.`;
}
