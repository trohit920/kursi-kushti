/**
 * Builds sculpted heads ahead of need, a short step at a time on idle turns, nearest the shown fighter
 * first, so a tap on a tile, and a random rival, find a head ready. Geometry goes in rigFace's cache,
 * and the next tile asked for moves to the front of the queue.
 */

import { FIGHTERS } from '../core/data/fighters';
import type { FighterDef } from '../core/types';
import { nextIdleTurn } from './idleTurns';
import { buildNextHeadStep } from './rigFace';

let building = false;
let queue: readonly FighterDef[] = [];

/** The roster with the fighters nearest a given one first, in the order the tiles sit. */
export function nearestFirst(roster: readonly FighterDef[], id: string): FighterDef[] {
  const at = Math.max(
    0,
    roster.findIndex((def) => def.id === id),
  );
  const distance = (index: number): number => {
    const gap = Math.abs(index - at);
    return Math.min(gap, roster.length - gap);
  };
  return roster
    .map((def, index) => ({ def, away: distance(index) }))
    .sort((a, b) => a.away - b.away)
    .map(({ def }) => def);
}

/** Runs one step of the first head in a queue with any left; returns false when all are built. */
export function buildOneHeadStep(defs: readonly FighterDef[]): boolean {
  for (const { visual } of defs) {
    if (visual.face !== undefined && buildNextHeadStep(visual.face, visual.palette)) return true;
  }
  return false;
}

/** Keeps building heads on idle turns, until every one is ready. */
async function pump(): Promise<void> {
  do {
    await nextIdleTurn();
  } while (buildOneHeadStep(queue));
  building = false;
}

/** Stops building ahead, as a match about to start needs the time; the next fighter shown starts it again. */
export function stopHeadsAhead(): void {
  queue = [];
}

/** Asks for heads to be built ahead, nearest this fighter first; a repeat only changes the order. */
export function buildHeadsAhead(id: string): void {
  queue = nearestFirst(Object.values(FIGHTERS), id);
  if (building) return;
  building = true;
  void pump();
}
