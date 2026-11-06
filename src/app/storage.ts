/**
 * Browser adapter that loads and writes the save through localStorage. Storage can be blocked, full
 * or replaced by something odd (an extension stub, a missing window), so any store failure at all
 * means "storage is unavailable" and the game carries on from memory.
 */

import { defaultSave, parseSave, type SaveData } from '../core/progression';

export const SAVE_KEY = 'neta-brawls-save';

/** The two Storage methods the adapter needs; tests pass a plain object. */
export type SaveStore = Pick<Storage, 'getItem' | 'setItem'>;

export interface StorageResult {
  /** False when the store was blocked or full, so the UI can say progress will not persist. */
  storageAvailable: boolean;
}

export interface LoadResult extends StorageResult {
  save: SaveData;
}

/** Returns the browser store, or null when merely touching localStorage throws. */
export function browserStore(): SaveStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Loads and sanitises the save; never throws, and falls back to defaults on any store failure. */
export function loadSave(store: SaveStore | null = browserStore()): LoadResult {
  if (store === null) return { save: defaultSave(), storageAvailable: false };
  try {
    return { save: parseSave(store.getItem(SAVE_KEY)), storageAvailable: true };
  } catch {
    return { save: defaultSave(), storageAvailable: false };
  }
}

/** Writes the save; never throws, and reports false on any store failure. */
export function writeSave(store: SaveStore | null, save: SaveData): StorageResult {
  if (store === null) return { storageAvailable: false };
  try {
    store.setItem(SAVE_KEY, JSON.stringify(save));
    return { storageAvailable: true };
  } catch {
    return { storageAvailable: false };
  }
}
