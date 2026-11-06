import { describe, expect, it } from 'vitest';
import { browserStore, loadSave, SAVE_KEY, type SaveStore, writeSave } from '../../src/app/storage';
import { defaultSave } from '../../src/core/progression';

type Store = SaveStore;

/** In-memory store with the two methods the adapter needs. */
function memoryStore(initial: Record<string, string> = {}): Store {
  const data = { ...initial };
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/** Store whose every access throws a DOM exception, like a blocked or full browser store. */
function throwingStore(name: string): Store {
  const fail = (): never => {
    throw new DOMException('blocked', name);
  };
  return { getItem: fail, setItem: fail };
}

/** Store whose every access throws something that is not a DOM exception. */
function brokenStore(error: unknown): Store {
  const fail = (): never => {
    throw error;
  };
  return { getItem: fail, setItem: fail };
}

describe('storage adapter', () => {
  it('uses the agreed key', () => {
    expect(SAVE_KEY).toBe('neta-brawls-save');
  });

  it('round-trips a save', () => {
    const store = memoryStore();
    const save = { ...defaultSave(), approval: 77 };
    expect(writeSave(store, save).storageAvailable).toBe(true);
    const loaded = loadSave(store);
    expect(loaded.save).toEqual(save);
    expect(loaded.storageAvailable).toBe(true);
  });

  it('returns defaults for an empty or corrupt store', () => {
    expect(loadSave(memoryStore()).save).toEqual(defaultSave());
    expect(loadSave(memoryStore({ [SAVE_KEY]: '{bad' })).save).toEqual(defaultSave());
  });

  it.each(['SecurityError', 'QuotaExceededError'])('load survives %s', (name) => {
    const loaded = loadSave(throwingStore(name));
    expect(loaded.save).toEqual(defaultSave());
    expect(loaded.storageAvailable).toBe(false);
  });

  it.each(['SecurityError', 'QuotaExceededError'])('write survives %s', (name) => {
    expect(writeSave(throwingStore(name), defaultSave()).storageAvailable).toBe(false);
  });

  it.each([
    ['a TypeError', new TypeError('not a function')],
    ['a plain Error', new Error('extension stub')],
    ['a thrown string', 'nope'],
  ])('load and write survive %s', (_label, error) => {
    const loaded = loadSave(brokenStore(error));
    expect(loaded.save).toEqual(defaultSave());
    expect(loaded.storageAvailable).toBe(false);
    expect(writeSave(brokenStore(error), defaultSave()).storageAvailable).toBe(false);
  });

  it('reports no store where touching the browser store throws', () => {
    expect(browserStore()).toBeNull();
  });

  it('survives a store that is missing altogether', () => {
    expect(loadSave(null).storageAvailable).toBe(false);
    expect(writeSave(null, defaultSave()).storageAvailable).toBe(false);
  });
});
