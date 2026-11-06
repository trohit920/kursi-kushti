/**
 * TLC: one fall with props on the floor. Items spawn from the match's seeded generator at fixed
 * intervals, on clear spots, up to a cap. Walking over a chair or ladder carries it for three hits; a
 * fighter knocked into a table takes a flat hit and breaks it. Items live in plain rules state.
 */

import { type HitAdjust, NO_HIT_ADJUST } from '../attacks';
import { ARENA_DEPTH, ARENA_WIDTH, FIGHTER_HALF_WIDTH } from '../constants';
import { inflictDamage } from '../passives';
import { randomInt } from '../rng';
import type { FighterState, Hit, MatchState } from '../types';
import type { FloorItem, FloorItemKind, HeldItem, HeldItemKind, TlcRules } from './modeTypes';

/** Hits an item is good for. */
export const ITEM_HITS = 3;
/** Extra damage a chair gives, in percent. */
export const CHAIR_DAMAGE_BONUS_PCT = 40;
/** Extra reach a ladder gives, in world units. */
export const LADDER_REACH_BONUS = 40;
/** Damage of going through a table. */
export const TABLE_DAMAGE = 100;
/** Ticks between spawns: 7 seconds. */
export const ITEM_SPAWN_INTERVAL_TICKS = 420;
/** Ticks before the first spawn: 3 seconds. */
export const FIRST_ITEM_TICKS = 180;
/** Most items on the floor at once. */
export const ITEM_FLOOR_CAP = 4;
/** Most tables at once: nobody picks one up, so without this they would fill the cap for good. */
export const TABLE_FLOOR_CAP = 2;
/** No item appears closer than this to a fighter, in world units. */
export const ITEM_CLEAR_RADIUS = 220;
/** A fighter this near an item's centre picks it up, in world units. */
export const ITEM_PICKUP_RADIUS = 70;
/** Size of a table's footprint on the floor, as a radius in world units. */
export const TABLE_RADIUS = 60;

/** No item spawns closer than this to a wall, in world units. */
const WALL_MARGIN = 120;
/** No item spawns closer than this to another item, in world units. */
const ITEM_SPACING = 170;
/** Tries to find a clear spot before a spawn gives up until the next interval. */
const SPAWN_TRIES = 8;
/** Least knockback speed left that counts as being knocked into a table, in units per tick. */
const TABLE_KNOCK_MIN_SPEED = 2;
const SPAWN_KINDS: readonly FloorItemKind[] = ['chair', 'ladder', 'table'];
const CARRIED_KINDS: readonly FloorItemKind[] = ['chair', 'ladder'];
const SIDES = [0, 1] as const;

/** Rules of a fresh TLC match. */
export function createTlcRules(): TlcRules {
  return {
    kind: 'tlc',
    items: [],
    held: [null, null],
    ticksToSpawn: FIRST_ITEM_TICKS,
    nextItemId: 1,
  };
}

/** The squared floor distance between a fighter and an item. */
function distanceSquared(fighter: FighterState, item: FloorItem): number {
  return (fighter.x - item.x) ** 2 + (fighter.z - item.z) ** 2;
}

/** True when a spot is far enough from both fighters, and from the items already down. */
function isClearSpot(
  state: MatchState,
  items: readonly FloorItem[],
  x: number,
  z: number,
): boolean {
  const spot = { id: 0, kind: 'chair' as const, x, z };
  const clearOfFighters = state.fighters.every(
    (fighter) => distanceSquared(fighter, spot) >= ITEM_CLEAR_RADIUS ** 2,
  );
  const clearOfItems = items.every(
    (item) => (item.x - x) ** 2 + (item.z - z) ** 2 >= ITEM_SPACING ** 2,
  );
  return clearOfFighters && clearOfItems;
}

/** Draws one number below a limit from the match's generator. */
function draw(state: MatchState, limit: number): number {
  const result = randomInt(state.rngState, limit);
  state.rngState = result.state;
  return result.value;
}

/** Draws a clear spot, or null when every try landed somewhere crowded. */
function drawSpot(state: MatchState, items: readonly FloorItem[]): { x: number; z: number } | null {
  for (let attempt = 0; attempt < SPAWN_TRIES; attempt++) {
    const x = WALL_MARGIN + draw(state, ARENA_WIDTH - 2 * WALL_MARGIN);
    const z = WALL_MARGIN + draw(state, ARENA_DEPTH - 2 * WALL_MARGIN);
    if (isClearSpot(state, items, x, z)) return { x, z };
  }
  return null;
}

/** Runs the spawn clock one tick and puts a new item down when it is due and there is room. */
function advanceSpawn(state: MatchState, rules: TlcRules): TlcRules {
  const ticksToSpawn = rules.ticksToSpawn - 1;
  if (ticksToSpawn > 0) return { ...rules, ticksToSpawn };
  const next = { ...rules, ticksToSpawn: ITEM_SPAWN_INTERVAL_TICKS };
  if (rules.items.length >= ITEM_FLOOR_CAP) return next;
  const tables = rules.items.filter((item) => item.kind === 'table').length;
  const kinds = tables >= TABLE_FLOOR_CAP ? CARRIED_KINDS : SPAWN_KINDS;
  const kind = kinds[draw(state, kinds.length)] ?? 'chair';
  const spot = drawSpot(state, rules.items);
  if (spot === null) return next;
  state.events.push({ type: 'itemSpawn', item: kind, x: spot.x, z: spot.z });
  const item: FloorItem = { id: rules.nextItemId, kind, ...spot };
  return { ...next, items: [...rules.items, item], nextItemId: rules.nextItemId + 1 };
}

/** True when a fighter can pick things up: free, on its feet and with empty hands. */
function canPickUp(fighter: FighterState, held: HeldItem | null): boolean {
  const free = fighter.action === 'idle' || fighter.action === 'walk';
  return free && fighter.grounded && held === null;
}

/** Who gets an item this tick: the closer fighter in range, and nobody on an exact tie. */
function claimantOf(state: MatchState, rules: TlcRules, item: FloorItem): 0 | 1 | null {
  if (item.kind === 'table') return null;
  const range = (side: 0 | 1): number | null => {
    const fighter = state.fighters[side];
    const distance = distanceSquared(fighter, item);
    const reachable = canPickUp(fighter, rules.held[side]) && distance <= ITEM_PICKUP_RADIUS ** 2;
    return reachable ? distance : null;
  };
  const first = range(0);
  const second = range(1);
  if (first === null) return second === null ? null : 1;
  if (second === null) return 0;
  if (first === second) return null;
  return first < second ? 0 : 1;
}

/** Hands items to whoever walked over them; decided from one view of the floor so no seat goes first. */
function applyPickups(state: MatchState, rules: TlcRules): TlcRules {
  const held: [HeldItem | null, HeldItem | null] = [rules.held[0], rules.held[1]];
  const items: FloorItem[] = [];
  for (const item of rules.items) {
    const side = claimantOf(state, rules, item);
    if (side === null || held[side] !== null || item.kind === 'table') {
      items.push(item);
      continue;
    }
    const kind: HeldItemKind = item.kind;
    held[side] = { kind, hitsLeft: ITEM_HITS };
    state.events.push({ type: 'itemPickup', fighter: side, item: kind });
  }
  return { ...rules, items, held };
}

/** Runs spawns and pickups for one tick. */
export function stepTlcFloor(state: MatchState): void {
  if (state.rules.kind !== 'tlc') return;
  state.rules = applyPickups(state, advanceSpawn(state, state.rules));
}

/** What the items in hand do to this tick's hits. */
export function itemHitAdjust(state: MatchState): HitAdjust {
  if (state.rules.kind !== 'tlc') return NO_HIT_ADJUST;
  const [first, second] = state.rules.held;
  return {
    ...NO_HIT_ADJUST,
    reachBonus: [
      first?.kind === 'ladder' ? LADDER_REACH_BONUS : 0,
      second?.kind === 'ladder' ? LADDER_REACH_BONUS : 0,
    ],
    damageBonusPct: [
      first?.kind === 'chair' ? CHAIR_DAMAGE_BONUS_PCT : 0,
      second?.kind === 'chair' ? CHAIR_DAMAGE_BONUS_PCT : 0,
    ],
  };
}

/** Takes a use off the item of every fighter who connected this tick. */
export function wearHeldItems(state: MatchState, connected: readonly Hit[]): void {
  if (state.rules.kind !== 'tlc') return;
  const held: [HeldItem | null, HeldItem | null] = [state.rules.held[0], state.rules.held[1]];
  for (const hit of connected) {
    const item = held[hit.attacker];
    if (item === null) continue;
    const hitsLeft = item.hitsLeft - 1;
    held[hit.attacker] = hitsLeft > 0 ? { ...item, hitsLeft } : null;
    if (hitsLeft === 0) {
      state.events.push({ type: 'itemSpent', fighter: hit.attacker, item: item.kind });
    }
  }
  state.rules = { ...state.rules, held };
}

/** True when a fighter is flying from a hit, in range of a table and heading toward it. */
function isKnockedInto(fighter: FighterState, table: FloorItem): boolean {
  const flying = fighter.action === 'hitstun' || fighter.action === 'guardBroken';
  if (!flying || fighter.knockbackSpeed < TABLE_KNOCK_MIN_SPEED) return false;
  const reach = TABLE_RADIUS + FIGHTER_HALF_WIDTH;
  if (distanceSquared(fighter, table) >= reach * reach) return false;
  const towardX = table.x - fighter.x;
  const towardZ = table.z - fighter.z;
  return fighter.knockbackDirX * towardX + fighter.knockbackDirZ * towardZ > 0;
}

/** Breaks each table a fighter was knocked into; both fighters pay if both landed on it this tick. */
export function breakTables(state: MatchState): void {
  if (state.rules.kind !== 'tlc') return;
  const items = state.rules.items.filter((item) => {
    if (item.kind !== 'table') return true;
    const victims = SIDES.filter((side) => isKnockedInto(state.fighters[side], item));
    for (const side of victims) {
      const attacker = side === 0 ? 1 : 0;
      inflictDamage(state, { attacker, defender: side }, TABLE_DAMAGE);
      state.events.push({
        type: 'tableBreak',
        fighter: side,
        x: item.x,
        z: item.z,
        damage: TABLE_DAMAGE,
      });
    }
    return victims.length === 0;
  });
  state.rules = { ...state.rules, items };
}
