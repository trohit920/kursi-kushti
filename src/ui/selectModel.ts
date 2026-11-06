/**
 * Pure logic of the character select screen. selectModel turns a save and a cursor into what each
 * roster slot shows (lock, cost, affordability), and the select-state functions move cursors, confirm
 * picks and decide who may pick what. It touches no DOM, so every rule here is covered by tests.
 */

import { resolveFighterDef } from '../core/customFighter';
import { FIGHTERS } from '../core/data/fighters';
import { getMove } from '../core/data/moves';
import { type SaveData, STARTER_FIGHTER_IDS, unlockCost } from '../core/progression';

/** Who is on the other side of the match. */
export type SelectMode = 'ai' | 'hotseat';
/** Index of a player. */
export type Side = 0 | 1;

/** Roster order on screen: everyone available from the start first, then the unlockable. */
export const ROSTER_IDS: readonly string[] = [
  ...STARTER_FIGHTER_IDS,
  ...Object.keys(FIGHTERS).filter((id) => !STARTER_FIGHTER_IDS.includes(id)),
];

/**
 * Where the slots of a select sit: the roster, then the player's own fighters, then the create tile,
 * then, for a Versus AI opponent only, the random slot. Fixed for one visit to the screen.
 */
export interface SlotLayout {
  /** Roster and custom fighter ids, in slot order. */
  fighterIds: readonly string[];
  /** The "Create your own" tile, right after the last fighter. */
  createSlot: number;
  /** The random opponent slot, right after the create tile. */
  randomSlot: number;
}

/** Most tiles one row of the strip can hold with every label readable at the smallest screen. */
const MAX_TILES_ONE_ROW = 16;
const HEX_RADIX = 16;
const HEX_DIGITS = 6;

/** What one roster slot shows. */
export interface SelectEntry {
  id: string;
  name: string;
  /** One-word label for the roster tile. */
  tileLabel: string;
  archetype: string;
  passiveName: string;
  passiveLine: string;
  specialName: string;
  superName: string;
  locked: boolean;
  /** Approval cost to buy; 0 for fighters that need no purchase. */
  cost: number;
  /** True only for a locked fighter the save can pay for right now. */
  affordable: boolean;
  /** True for a fighter the player made. */
  isCustom: boolean;
  /** Shirt colour as a CSS hex string. */
  shirtColor: string;
  /** Waistcoat colour as a CSS hex string. */
  vestColor: string;
}

/** Everything the screen shows for one cursor position. */
export interface SelectModel {
  entries: SelectEntry[];
  /** The cursor, wrapped over the fighters and the create tile. */
  cursor: number;
  /** The fighter under the cursor; null on the create tile. */
  highlighted: SelectEntry | null;
}

/** Cursors and confirmations of the two players. */
export interface SelectState {
  mode: SelectMode;
  cursors: [number, number];
  confirmed: [boolean, boolean];
  layout: SlotLayout;
}

/** What a key press asks for. */
export type SelectKeyAction =
  | { kind: 'move'; side: Side; delta: number }
  | { kind: 'confirm'; side: Side }
  | { kind: 'buy' }
  | { kind: 'edit' }
  | { kind: 'back' };

/** Raised when a roster slot has no fighter, which would be a bug in the slot arithmetic. */
export class EmptyRosterSlotError extends Error {
  constructor(slot: number) {
    super(`Roster slot ${slot} has no fighter`);
    this.name = 'EmptyRosterSlotError';
  }
}

/** Formats a 0xRRGGBB colour for CSS. */
function cssColor(color: number): string {
  return `#${color.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')}`;
}

/** Columns of the roster strip: one row while the tiles fit, otherwise two even rows. */
export function rosterColumns(tileCount: number): number {
  return tileCount <= MAX_TILES_ONE_ROW ? tileCount : Math.ceil(tileCount / 2);
}

/** Wraps any integer into 0..count-1, for negative values too. */
export function wrapCursor(cursor: number, count: number): number {
  return ((cursor % count) + count) % count;
}

/** Raised when a slot's fighter is in neither the roster nor the save, which would be a bug. */
export class MissingFighterError extends Error {
  constructor(fighterId: string) {
    super(`No definition for fighter ${fighterId}`);
    this.name = 'MissingFighterError';
  }
}

/** Lays out the slots for a save. */
export function slotLayout(save: SaveData): SlotLayout {
  const fighterIds = [...ROSTER_IDS, ...save.customFighters.map((spec) => spec.id)];
  return { fighterIds, createSlot: fighterIds.length, randomSlot: fighterIds.length + 1 };
}

/** True when the player may use a fighter: unlocked in the roster, or one of their own. */
export function isOwned(save: SaveData, id: string): boolean {
  return save.unlocked.includes(id) || save.customFighters.some((spec) => spec.id === id);
}

/** Builds what a roster slot shows for a save. */
function buildEntry(id: string, save: SaveData): SelectEntry {
  const def = resolveFighterDef(save.customFighters, id);
  if (def === null) throw new MissingFighterError(id);
  const isCustom = !Object.hasOwn(FIGHTERS, id);
  const locked = !isOwned(save, id);
  const cost = unlockCost(id);
  return {
    id,
    name: def.name,
    tileLabel: def.tileLabel,
    archetype: def.archetype,
    passiveName: def.passiveName,
    passiveLine: def.passiveLine,
    specialName: getMove(def.specialMoveId).name,
    superName: getMove(def.superMoveId).name,
    locked,
    cost,
    affordable: locked && save.approval >= cost,
    isCustom,
    shirtColor: cssColor(def.visual.palette.shirt),
    vestColor: cssColor(def.visual.palette.vest),
  };
}

/** Works out the lock and affordability of every fighter and which one the cursor is on. */
export function selectModel(save: SaveData, cursor: number): SelectModel {
  const layout = slotLayout(save);
  const entries = layout.fighterIds.map((id) => buildEntry(id, save));
  const wrapped = wrapCursor(cursor, layout.createSlot + 1);
  return { entries, cursor: wrapped, highlighted: entries[wrapped] ?? null };
}

/** The fighter in a slot, or null for the create tile and the random slot. */
export function slotFighter(layout: SlotLayout, slot: number): string | null {
  return layout.fighterIds[slot] ?? null;
}

/** True when a slot is the "Create your own" tile. */
export function isCreateSlot(state: SelectState, slot: number): boolean {
  return slot === state.layout.createSlot;
}

/** Picks a slot among the fighters the player owns from a random draw, so no party starts first. */
export function randomUnlockedSlot(save: SaveData, draw: number): number {
  const open = slotLayout(save).fighterIds.flatMap((id, slot) => (isOwned(save, id) ? [slot] : []));
  return open[draw % open.length] ?? 0;
}

/** The first slot after the given one, wrapping, that holds a fighter the player owns. */
function nextOwnedSlot(save: SaveData, layout: SlotLayout, first: number): number {
  for (let step = 1; step <= layout.fighterIds.length; step++) {
    const slot = wrapCursor(first + step, layout.fighterIds.length);
    const id = layout.fighterIds[slot];
    if (id !== undefined && isOwned(save, id)) return slot;
  }
  return first;
}

/**
 * Starts a selection: Versus AI defaults the opponent to random; hotseat players start apart, with
 * the second cursor on the next fighter the player owns, never on a locked one.
 */
export function createSelect(mode: SelectMode, save: SaveData, firstCursor = 0): SelectState {
  const layout = slotLayout(save);
  const second = mode === 'ai' ? layout.randomSlot : nextOwnedSlot(save, layout, firstCursor);
  return { mode, cursors: [firstCursor, second], confirmed: [false, false], layout };
}

/** Number of slots a side moves through; only a Versus AI opponent has the random slot. */
function slotCount(state: SelectState, side: Side): number {
  const withCreate = state.layout.createSlot + 1;
  return state.mode === 'ai' && side === 1 ? withCreate + 1 : withCreate;
}

/** The first side still choosing, or null when both have confirmed; pointer input acts for it. */
export function nextChoosingSide(state: SelectState): Side | null {
  if (!state.confirmed[0]) return 0;
  return state.confirmed[1] ? null : 1;
}

/** True while a side may still change its pick. */
export function sideCanAct(state: SelectState, side: Side): boolean {
  if (state.confirmed[side]) return false;
  return state.mode === 'hotseat' || nextChoosingSide(state) === side;
}

/** Moves a side's cursor by delta, wrapping; a side that cannot act stays put. */
export function moveSelect(state: SelectState, side: Side, delta: number): SelectState {
  if (!sideCanAct(state, side)) return state;
  return pointSelect(state, side, state.cursors[side] + delta);
}

/** Puts a side's cursor on a slot, wrapping; a side that cannot act stays put. */
export function pointSelect(state: SelectState, side: Side, slot: number): SelectState {
  if (!sideCanAct(state, side)) return state;
  const cursors: [number, number] = [...state.cursors];
  cursors[side] = wrapCursor(slot, slotCount(state, side));
  return { ...state, cursors };
}

/** True when a side must own the fighter it picks; a Versus AI opponent never has to. */
export function sideNeedsUnlock(state: SelectState, side: Side): boolean {
  return state.mode === 'hotseat' || side === 0;
}

/** True when the side may confirm its current slot: its turn, and not on a locked fighter. */
export function canConfirm(state: SelectState, save: SaveData, side: Side): boolean {
  if (!sideCanAct(state, side)) return false;
  if (!sideNeedsUnlock(state, side)) return true;
  const id = slotFighter(state.layout, state.cursors[side]);
  return id !== null && isOwned(save, id);
}

/** Confirms a side's pick; a pick that is not allowed leaves the state unchanged. */
export function confirmSelect(state: SelectState, save: SaveData, side: Side): SelectState {
  if (!canConfirm(state, save, side)) return state;
  const confirmed: [boolean, boolean] = [...state.confirmed];
  confirmed[side] = true;
  return { ...state, confirmed };
}

/** Takes back the latest confirmation, or returns null when nothing is confirmed. */
export function undoConfirm(state: SelectState): SelectState | null {
  if (state.confirmed[1]) return { ...state, confirmed: [state.confirmed[0], false] };
  if (state.confirmed[0]) return { ...state, confirmed: [false, false] };
  return null;
}

/** True once both sides have confirmed. */
export function isSelectComplete(state: SelectState): boolean {
  return state.confirmed[0] && state.confirmed[1];
}

/** The fighter ids of a finished selection; a random slot draws from the roster, never a custom fighter. */
export function resolveFighters(state: SelectState, randomDraw: number): [string, string] {
  const first = slotFighter(state.layout, state.cursors[0]);
  if (first === null) throw new EmptyRosterSlotError(state.cursors[0]);
  const chosen = slotFighter(state.layout, state.cursors[1]);
  if (chosen !== null) return [first, chosen];
  const others = ROSTER_IDS.filter((id) => id !== first);
  const drawn = others[wrapCursor(randomDraw, others.length)];
  if (drawn === undefined) throw new EmptyRosterSlotError(state.cursors[1]);
  return [first, drawn];
}

/** The locked, affordable fighter a buy would purchase for a side, or for the first side able. */
export function buyTarget(state: SelectState, save: SaveData, onlySide?: Side): string | null {
  const sides: readonly Side[] = onlySide === undefined ? [0, 1] : [onlySide];
  for (const side of sides) {
    if (!sideCanAct(state, side) || !sideNeedsUnlock(state, side)) continue;
    const id = slotFighter(state.layout, state.cursors[side]);
    if (id === null) continue;
    if (!isOwned(save, id) && save.approval >= unlockCost(id)) return id;
  }
  return null;
}

const MOVE_DELTAS: Readonly<Record<string, number>> = {
  KeyA: -1,
  KeyD: 1,
  ArrowLeft: -1,
  ArrowRight: 1,
};
const SIDE_ONE_MOVE_KEYS: ReadonlySet<string> = new Set(['ArrowLeft', 'ArrowRight']);
const HOTSEAT_CONFIRM_KEYS: Readonly<Record<string, Side>> = { KeyJ: 0, Comma: 1 };
const SOLO_CONFIRM_KEYS: ReadonlySet<string> = new Set(['KeyJ', 'Enter', 'Space']);
const BACK_KEY = 'Escape';
const BUY_KEY = 'KeyB';
const EDIT_KEY = 'KeyE';
const ENTER_KEY = 'Enter';

/** Maps a key in hotseat: each player has their own move and confirm keys. */
function hotseatKeyAction(code: string, state: SelectState): SelectKeyAction | null {
  const delta = MOVE_DELTAS[code];
  if (delta !== undefined) {
    return { kind: 'move', side: SIDE_ONE_MOVE_KEYS.has(code) ? 1 : 0, delta };
  }
  const side = HOTSEAT_CONFIRM_KEYS[code];
  if (side !== undefined) return { kind: 'confirm', side };
  if (code !== ENTER_KEY) return null;
  const waiting = nextChoosingSide(state);
  return waiting === null ? null : { kind: 'confirm', side: waiting };
}

/** Maps a key in Versus AI: every key acts for whichever side is choosing. */
function soloKeyAction(code: string, state: SelectState): SelectKeyAction | null {
  const side = nextChoosingSide(state);
  if (side === null) return null;
  const delta = MOVE_DELTAS[code];
  if (delta !== undefined) return { kind: 'move', side, delta };
  return SOLO_CONFIRM_KEYS.has(code) ? { kind: 'confirm', side } : null;
}

/** Works out what a key press asks for on the select screen, or null for an unrelated key. */
export function selectKeyAction(code: string, state: SelectState): SelectKeyAction | null {
  if (code === BACK_KEY) return { kind: 'back' };
  if (code === BUY_KEY) return { kind: 'buy' };
  if (code === EDIT_KEY) return { kind: 'edit' };
  return state.mode === 'hotseat' ? hotseatKeyAction(code, state) : soloKeyAction(code, state);
}
