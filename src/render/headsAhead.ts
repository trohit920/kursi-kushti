/**
 * Builds sculpted heads ahead of need, a short step at a time on idle turns, nearest the shown fighter
 * first, so a tap on a tile, and a random rival, find a head ready. Geometry goes in rigFace's cache,
 * and the next tile asked for moves to the front of the queue. It waits for the stage to warm, and a
 * real match start shuts it for good; heads not built by then build at their own tap.
 */

import { FIGHTERS } from '../core/data/fighters';
import type { FighterDef } from '../core/types';
import { nextIdleTurn } from './idleTurns';
import { buildNextHeadStep } from './rigFace';

/** Whether heads may be built ahead: not while the stage warms, and never after a real match starts. */
export class HeadsAheadGate {
  private opened = false;
  private latched = false;

  /** Lets building begin; does nothing once latched shut. */
  open(): void {
    this.opened = true;
  }

  /** Shuts for good, so nothing a later screen shows can start building again. */
  latchShut(): void {
    this.latched = true;
  }

  /** True when building may run. */
  mayBuild(): boolean {
    return this.opened && !this.latched;
  }
}

const gate = new HeadsAheadGate();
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
  } while (gate.mayBuild() && buildOneHeadStep(queue));
  building = false;
}

/** Starts the pump if the gate allows it and it is not running. */
function startPump(): void {
  if (building || !gate.mayBuild()) return;
  building = true;
  void pump();
}

/** Asks for heads to be built ahead, nearest this fighter first; a repeat only changes the order. */
export function buildHeadsAhead(id: string): void {
  queue = nearestFirst(Object.values(FIGHTERS), id);
  startPump();
}

/** The stage has finished warming, so idle turns are free for heads. */
export function openHeadsAhead(): void {
  gate.open();
  startPump();
}

/** A real match is starting: stops building ahead for good, so it has the time to itself. */
export function latchHeadsAheadShut(): void {
  gate.latchShut();
  queue = [];
}
