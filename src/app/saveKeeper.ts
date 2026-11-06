/**
 * Holds the player's save and every change made to it: buying a fighter, keeping or deleting a made
 * fighter, and awarding a match or a run. Each change writes the save straight away and remembers
 * whether storage worked, so the screens only ask what the save is now.
 */

import { type CustomFighterSpec, removeCustomSpec, saveCustomSpec } from '../core/customFighter';
import {
  awardMatch,
  awardRun,
  type MatchResult,
  type Options,
  purchaseUnlock,
  type RunResult,
  type SaveData,
} from '../core/progression';
import { loadSave, type SaveStore, writeSave } from './storage';

/** The save before and after an award, so results can show what changed. */
export interface Awarded {
  before: SaveData;
  after: SaveData;
}

/** Owns the save for the whole session. */
export class SaveKeeper {
  private current: SaveData;
  private available: boolean;
  private readonly store: SaveStore | null;

  constructor(store: SaveStore | null) {
    this.store = store;
    const loaded = loadSave(store);
    this.current = loaded.save;
    this.available = loaded.storageAvailable;
  }

  /** The save as it is now. */
  get save(): SaveData {
    return this.current;
  }

  /** False once the browser refused to store the save. */
  get storageAvailable(): boolean {
    return this.available;
  }

  /** Buys a fighter. */
  buy(fighterId: string): void {
    this.replace(purchaseUnlock(this.current, fighterId));
  }

  /** Keeps a made or edited fighter. */
  saveCustom(spec: CustomFighterSpec): void {
    this.replace({
      ...this.current,
      customFighters: saveCustomSpec(this.current.customFighters, spec),
    });
  }

  /** Deletes a made fighter; its leaderboard entries stay. */
  deleteCustom(id: string): void {
    this.replace({
      ...this.current,
      customFighters: removeCustomSpec(this.current.customFighters, id),
    });
  }

  /** Keeps new volume options. */
  setOptions(options: Options): void {
    this.replace({ ...this.current, options });
  }

  /** Awards a finished match, once. */
  awardMatch(result: MatchResult): Awarded {
    const before = this.current;
    this.replace(awardMatch(before, result));
    return { before, after: this.current };
  }

  /** Awards a finished run, once. */
  awardRun(result: RunResult): Awarded {
    const before = this.current;
    this.replace(awardRun(before, result));
    return { before, after: this.current };
  }

  /** Takes a new save and stores it, remembering whether that worked. */
  private replace(next: SaveData): void {
    this.current = next;
    this.available = writeSave(this.store, next).storageAvailable;
  }
}
