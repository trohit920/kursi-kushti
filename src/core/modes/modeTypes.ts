/**
 * The plain-data state of each match mode, held in `MatchState.rules` and selected at createMatch.
 * Classic keeps nothing here, so a classic match is what it always was. Every field is a whole number,
 * and the step never edits one of these objects in place: it swaps in a new one.
 */

/** Names one set of match rules. */
export type RulesKind = 'classic' | 'lastman' | 'nomans' | 'tlc';

/** Rounds, a clock and a fall per round; no extra state. */
export interface ClassicRules {
  kind: 'classic';
}

/** How one fighter stands in Last Man Standing. */
export interface LastManSide {
  /** Falls so far, counting the one in progress. */
  falls: number;
  /** Ticks left on the count; 0 while standing or getting up. */
  countTicks: number;
  /** Ticks since this fall began; 0 while standing. */
  downTicks: number;
  /** Fresh attack or jump presses since this fall began. */
  presses: number;
  /** Ticks left of getting up; 0 unless rising. */
  riseTicks: number;
  /** Ticks left in which a fighter just up cannot be hit, though it can act; 0 otherwise. */
  graceTicks: number;
}

/** One continuous fight: falls, counts and comebacks. */
export interface LastManRules {
  kind: 'lastman';
  sides: [LastManSide, LastManSide];
}

/** A rectangle on the floor, in world units. */
export interface FloorRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** One fall on a floor that shrinks in steps. */
export interface NoMansRules {
  kind: 'nomans';
  /** Shrink steps taken so far. */
  step: number;
  /** Ticks until the next step; 0 once the floor is at its smallest. */
  ticksToStep: number;
  /** Where a fighter takes no damage now. */
  safe: FloorRect;
  /** What the next step leaves, shown ahead of it; null between warnings. */
  warning: FloorRect | null;
}

/** An item that can be carried. */
export type HeldItemKind = 'chair' | 'ladder';

/** An item that can lie on the floor. */
export type FloorItemKind = HeldItemKind | 'table';

/** One item lying on the floor. */
export interface FloorItem {
  id: number;
  kind: FloorItemKind;
  x: number;
  z: number;
}

/** An item in a fighter's hand. */
export interface HeldItem {
  kind: HeldItemKind;
  /** Hits it has left in it. */
  hitsLeft: number;
}

/** One fall with tables, ladders and chairs on the floor. */
export interface TlcRules {
  kind: 'tlc';
  items: FloorItem[];
  held: [HeldItem | null, HeldItem | null];
  /** Ticks until the next spawn. */
  ticksToSpawn: number;
  nextItemId: number;
}

/** The rules of one match. */
export type MatchRules = ClassicRules | LastManRules | NoMansRules | TlcRules;
