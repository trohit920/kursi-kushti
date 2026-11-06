import { describe, expect, it } from 'vitest';
import { SaveKeeper } from '../../src/app/saveKeeper';
import { SAVE_KEY, type SaveStore } from '../../src/app/storage';
import { defaultChoices, visualFromChoices } from '../../src/core/customFighter';
import { type MatchResult, NotEnoughApprovalError, parseSave } from '../../src/core/progression';

const RICH_APPROVAL = 1000;
const SHAW_COST = 300;

/** In-memory store with the two methods the keeper needs. */
function memoryStore(initial: Record<string, string> = {}): SaveStore {
  const data = { ...initial };
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/** A store that refuses every write, like a full or blocked browser store. */
function fullStore(): SaveStore {
  return {
    getItem: () => null,
    setItem: () => {
      throw new DOMException('full', 'QuotaExceededError');
    },
  };
}

const WIN: MatchResult = {
  mode: 'ai',
  playerFighterId: 'mody',
  opponentFighterId: 'cyber',
  difficulty: 'mla',
  playerWon: true,
  isDraw: false,
  healthPct: 80,
  roundsWon: 2,
};

describe('SaveKeeper', () => {
  it('stores a purchase and spends the approval', () => {
    const store = memoryStore({
      [SAVE_KEY]: JSON.stringify({ ...parseSave(null), approval: RICH_APPROVAL }),
    });
    const keeper = new SaveKeeper(store);
    keeper.buy('shaw');
    expect(keeper.save.unlocked).toContain('shaw');
    expect(keeper.save.approval).toBe(RICH_APPROVAL - SHAW_COST);
    expect(parseSave(store.getItem(SAVE_KEY)).unlocked).toContain('shaw');
  });

  it('leaves the save alone when a purchase is too dear', () => {
    const keeper = new SaveKeeper(memoryStore());
    expect(() => keeper.buy('shaw')).toThrow(NotEnoughApprovalError);
    expect(keeper.save.unlocked).not.toContain('shaw');
  });

  it('returns the save before and after an award, and stores the after', () => {
    const store = memoryStore();
    const keeper = new SaveKeeper(store);
    const { before, after } = keeper.awardMatch(WIN);
    expect(before.approval).toBe(0);
    expect(after.approval).toBeGreaterThan(0);
    expect(parseSave(store.getItem(SAVE_KEY)).approval).toBe(after.approval);
  });

  it('keeps and deletes a made fighter', () => {
    const keeper = new SaveKeeper(memoryStore());
    const spec = {
      id: 'custom-abcd',
      name: 'Test',
      style: 'mody',
      visual: visualFromChoices(defaultChoices()),
    };
    keeper.saveCustom(spec);
    expect(keeper.save.customFighters.map((made) => made.id)).toEqual(['custom-abcd']);
    keeper.deleteCustom('custom-abcd');
    expect(keeper.save.customFighters).toEqual([]);
  });

  it('stores new volumes so a reload finds them', () => {
    const store = memoryStore();
    new SaveKeeper(store).setOptions({ masterVolume: 30, musicVolume: 0, sfxVolume: 75 });
    expect(new SaveKeeper(store).save.options).toEqual({
      masterVolume: 30,
      musicVolume: 0,
      sfxVolume: 75,
    });
  });

  it('keeps playing from memory and says so when storage refuses a write', () => {
    const keeper = new SaveKeeper(fullStore());
    expect(keeper.storageAvailable).toBe(true);
    keeper.awardMatch(WIN);
    expect(keeper.storageAvailable).toBe(false);
    expect(keeper.save.approval).toBeGreaterThan(0);
  });
});
