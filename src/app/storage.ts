/**
 * Browser adapter that loads and writes the save through localStorage. Storage can be blocked or full,
 * so every access is guarded against DOM exceptions and reports whether storage worked.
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
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return null;
  }
}

/** Loads and sanitises the save; falls back to defaults when storage is missing or blocked. */
export function loadSave(store: SaveStore | null = browserStore()): LoadResult {
  if (store === null) return { save: defaultSave(), storageAvailable: false };
  try {
    return { save: parseSave(store.getItem(SAVE_KEY)), storageAvailable: true };
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return { save: defaultSave(), storageAvailable: false };
  }
}

/** Writes the save; never throws, and reports false when the write was refused. */
export function writeSave(store: SaveStore | null, save: SaveData): StorageResult {
  if (store === null) return { storageAvailable: false };
  try {
    store.setItem(SAVE_KEY, JSON.stringify(save));
    return { storageAvailable: true };
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return { storageAvailable: false };
  }
}
