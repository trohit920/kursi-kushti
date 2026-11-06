/**
 * The match types on offer: display name, one-line rule, the arena each is fought in, and who can
 * play it. Plain data plus one rule, so the menu, the flow and the renderer read the same table.
 */

import type { RulesKind } from './modes/modeTypes';

/** Every match type, in id form. */
export type MatchTypeId = 'classic' | 'rally' | 'lastman' | 'nomans' | 'tlc' | 'tournament';

/** Every arena, one per match type. */
export const ARENA_IDS = [
  'rallyGround',
  'packedRally',
  'countingHall',
  'monsoonStage',
  'assemblyHall',
  'debateStudio',
] as const;

/** Names one arena. */
export type ArenaId = (typeof ARENA_IDS)[number];

/** Who is on the other side of a match. */
export type MatchMode = 'ai' | 'hotseat';

/** Why a match type cannot be started right now. */
export type MatchTypeBlock = 'comingSoon' | 'onePlayerOnly';

/** One line of the match type menu. */
export interface MatchTypeDef {
  name: string;
  rule: string;
  arena: ArenaId;
  /** False until the type's rules exist. */
  playable: boolean;
  /** True when two people can play it on one keyboard. */
  hotseat: boolean;
}

/** Match types in menu order. */
export const MATCH_TYPE_ORDER: readonly MatchTypeId[] = [
  'classic',
  'rally',
  'lastman',
  'nomans',
  'tlc',
  'tournament',
];

/** Everything about each match type. */
export const MATCH_TYPES: Readonly<Record<MatchTypeId, MatchTypeDef>> = {
  classic: {
    name: 'Classic',
    rule: 'Best of three. Loudest podium wins.',
    arena: 'rallyGround',
    playable: true,
    hotseat: true,
  },
  rally: {
    name: 'Rally Rumble',
    rule: 'Five rivals in a row. The bruises carry over.',
    arena: 'packedRally',
    playable: true,
    hotseat: false,
  },
  lastman: {
    name: 'Last Man Standing',
    rule: 'No clock. Stay down for ten and lose your seat.',
    arena: 'countingHall',
    playable: true,
    hotseat: true,
  },
  nomans: {
    name: 'No Man Standing',
    rule: 'One fall. The floor shrinks like a budget.',
    arena: 'monsoonStage',
    playable: true,
    hotseat: true,
  },
  tlc: {
    name: 'TLC',
    rule: 'Tables, ladders, chairs. Standard session procedure.',
    arena: 'assemblyHall',
    playable: true,
    hotseat: true,
  },
  tournament: {
    name: 'Tournament',
    rule: 'Eight netas, three rounds, one very small trophy.',
    arena: 'debateStudio',
    playable: true,
    hotseat: false,
  },
};

/** Why a type cannot be started in a mode, or null when it can. */
export function matchTypeBlock(id: MatchTypeId, mode: MatchMode): MatchTypeBlock | null {
  const type = MATCH_TYPES[id];
  if (!type.playable) return 'comingSoon';
  return mode === 'hotseat' && !type.hotseat ? 'onePlayerOnly' : null;
}

/** The rules a match type runs its fights under; runs of fights are classic fights. */
export function rulesOfMatchType(id: MatchTypeId): RulesKind {
  return id === 'lastman' || id === 'nomans' || id === 'tlc' ? id : 'classic';
}
