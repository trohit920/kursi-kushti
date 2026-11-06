import { describe, expect, it } from 'vitest';
import {
  ARENA_IDS,
  MATCH_TYPE_ORDER,
  MATCH_TYPES,
  matchTypeBlock,
  rulesOfMatchType,
} from '../../src/core/matchTypes';
import { BANNED_WORDS, WORD_PATTERN } from './contentWords';

describe('MATCH_TYPES', () => {
  it('lists the six types in menu order with their display names', () => {
    expect(MATCH_TYPE_ORDER.map((id) => MATCH_TYPES[id].name)).toEqual([
      'Classic',
      'Rally Rumble',
      'Last Man Standing',
      'No Man Standing',
      'TLC',
      'Tournament',
    ]);
  });

  it('gives each type its own arena', () => {
    const arenas = MATCH_TYPE_ORDER.map((id) => MATCH_TYPES[id].arena);
    expect(new Set(arenas).size).toBe(MATCH_TYPE_ORDER.length);
    expect([...arenas].sort()).toEqual([...ARENA_IDS].sort());
    expect(MATCH_TYPES.classic.arena).toBe('rallyGround');
    expect(MATCH_TYPES.rally.arena).toBe('packedRally');
    expect(MATCH_TYPES.lastman.arena).toBe('countingHall');
    expect(MATCH_TYPES.nomans.arena).toBe('monsoonStage');
    expect(MATCH_TYPES.tlc.arena).toBe('assemblyHall');
    expect(MATCH_TYPES.tournament.arena).toBe('debateStudio');
  });

  it('has a short one-line rule per type, with no banned word', () => {
    const MAX_RULE_LENGTH = 60;
    for (const id of MATCH_TYPE_ORDER) {
      const { name, rule } = MATCH_TYPES[id];
      expect(rule.length).toBeGreaterThan(0);
      expect(rule.length).toBeLessThanOrEqual(MAX_RULE_LENGTH);
      const words = `${name} ${rule}`.toLowerCase().match(WORD_PATTERN) ?? [];
      expect(words.filter((word) => BANNED_WORDS.includes(word))).toEqual([]);
    }
  });
});

describe('rulesOfMatchType', () => {
  it('gives each mode its own rules and every other type classic rules', () => {
    expect(rulesOfMatchType('lastman')).toBe('lastman');
    expect(rulesOfMatchType('nomans')).toBe('nomans');
    expect(rulesOfMatchType('tlc')).toBe('tlc');
    for (const id of ['classic', 'rally', 'tournament'] as const) {
      expect(rulesOfMatchType(id)).toBe('classic');
    }
  });
});

describe('matchTypeBlock', () => {
  it('has no type left that is not open to a single player', () => {
    for (const id of MATCH_TYPE_ORDER) expect(matchTypeBlock(id, 'ai')).toBeNull();
  });

  it.each(['lastman', 'nomans', 'tlc'] as const)('%s opens in both modes', (id) => {
    expect(matchTypeBlock(id, 'ai')).toBeNull();
    expect(matchTypeBlock(id, 'hotseat')).toBeNull();
  });

  it('opens Classic in both modes and the two runs to one player only', () => {
    expect(matchTypeBlock('classic', 'ai')).toBeNull();
    expect(matchTypeBlock('classic', 'hotseat')).toBeNull();
    for (const id of ['rally', 'tournament'] as const) {
      expect(matchTypeBlock(id, 'ai')).toBeNull();
      expect(matchTypeBlock(id, 'hotseat')).toBe('onePlayerOnly');
    }
  });
});
