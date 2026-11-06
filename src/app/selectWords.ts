/**
 * The words a match type adds around select and the pre-match screen, worked out from plain tables, so
 * the flow only has to place them.
 */

import type { DifficultyId } from '../core/ai/difficulty';
import { MATCH_TYPES, type MatchTypeId, rulesOfMatchType } from '../core/matchTypes';
import { DIFFICULTY_NAMES, RUMBLE_RIVAL_NAME, TOURNAMENT_RIVAL_NAME } from '../ui/copy';
import type { FightBanner } from './runFlow';

const HOTSEAT_LABEL = '2 Players';

/** The rival column of a run of fights, where the player picks only their own; null otherwise. */
export function soloPick(matchType: MatchTypeId): { name: string; line: string } | null {
  if (matchType !== 'rally' && matchType !== 'tournament') return null;
  const name = matchType === 'rally' ? RUMBLE_RIVAL_NAME : TOURNAMENT_RIVAL_NAME;
  return { name, line: MATCH_TYPES[matchType].rule };
}

/** The words after the select heading. */
export function selectLabel(difficulty: DifficultyId | null, matchType: MatchTypeId): string {
  if (difficulty === null) return HOTSEAT_LABEL;
  const tier = DIFFICULTY_NAMES[difficulty];
  return matchType === 'classic' ? tier : `${MATCH_TYPES[matchType].name}, ${tier}`;
}

/** The heading before a mode's fight: its name and its rule; classic needs none. */
export function ruleBanner(matchType: MatchTypeId): FightBanner | null {
  if (rulesOfMatchType(matchType) === 'classic') return null;
  const { name, rule } = MATCH_TYPES[matchType];
  return { title: name, note: rule };
}
