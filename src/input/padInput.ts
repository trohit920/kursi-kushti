/**
 * Gamepad input for a match. Once per frame it reads the browser's pads, gives them to players one
 * and two (see padSlots), and turns them into input frames. A pad that goes missing gives no input at
 * once, and a pad that arrives, a match that starts or a resume holds back every control already down
 * until it is let go of, so a reconnect or a pause never leaves a button stuck or fires one.
 */

import { type InputFrame, NO_INPUT } from '../core/types';
import { FrameCache } from './frameCache';
import { blockHeld, gateFrame, PAD_DEADZONE, type PadSnapshot, padToFrame } from './gamepad';
import { assignPads, type PadAssignment } from './padSlots';

/** Pads beyond this index cannot be told apart in the connected mask and are ignored. */
const MAX_PAD_INDEX = 30;

/** What a browser pad offers that is read here; Gamepad satisfies it. */
export interface RawPad {
  readonly connected: boolean;
  readonly index: number;
  readonly axes: ReadonlyArray<number>;
  readonly buttons: ReadonlyArray<{ readonly pressed: boolean }>;
}

/** Returns the pads the browser knows, with null for empty slots; absent in browsers without the API. */
export type PadSource = () => ArrayLike<RawPad | null>;

type PadList = ArrayLike<RawPad | null>;

/** One browser read per animation frame, shared by the menu reader, the match reader and the gate. */
const padCache = new FrameCache<PadList>(
  () => navigator.getGamepads(),
  () => {
    const time = (document.timeline as DocumentTimeline | undefined)?.currentTime;
    return typeof time === 'number' ? time : null;
  },
);
let listening = false;

/** Makes the next browserPads call read the browser again; a pad plugged in or out changed the list. */
export function invalidateBrowserPads(): void {
  padCache.invalidate();
}

/** Starts dropping the cache on pad connect and disconnect, once. */
function listenForPadEvents(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('gamepadconnected', invalidateBrowserPads);
  window.addEventListener('gamepaddisconnected', invalidateBrowserPads);
}

/** The browser's pads, shared by every reader in one animation frame, or none without the API. */
export function browserPads(): PadList {
  if (typeof navigator.getGamepads !== 'function') return [];
  listenForPadEvents();
  return padCache.get();
}

/** Copies a pad's axes and pressed flags into a reused snapshot. */
export function fillSnapshot(pad: RawPad, out: PadSnapshot): PadSnapshot {
  out.axes.length = pad.axes.length;
  for (let i = 0; i < pad.axes.length; i++) out.axes[i] = pad.axes[i] ?? 0;
  out.buttons.length = pad.buttons.length;
  for (let i = 0; i < pad.buttons.length; i++) out.buttons[i] = pad.buttons[i]?.pressed === true;
  return out;
}

/** Everything kept for one player's pad between frames, reused so a frame allocates nothing. */
interface Slot {
  /** The pad index feeding this player, or null for none. */
  source: number | null;
  snapshot: PadSnapshot;
  raw: InputFrame;
  blocked: InputFrame;
  out: InputFrame;
}

/** Makes an empty slot. */
function createSlot(): Slot {
  return {
    source: null,
    snapshot: { axes: [], buttons: [] },
    raw: { ...NO_INPUT },
    blocked: { ...NO_INPUT },
    out: { ...NO_INPUT },
  };
}

/** Reads the pads of one match. */
export class PadInput {
  private readonly source: PadSource;
  private readonly compact: boolean;
  private assignment: PadAssignment = [null, null];
  private connectedMask = 0;
  private readonly slots: [Slot, Slot] = [createSlot(), createSlot()];
  private readonly frames: readonly [InputFrame, InputFrame] = [
    this.slots[0].out,
    this.slots[1].out,
  ];
  private rearmed = true;

  /** compact is true when only one person can play (against the AI), so a lone pad is player 1's. */
  constructor(compact: boolean, source: PadSource = browserPads) {
    this.compact = compact;
    this.source = source;
  }

  /** Holds back every control that is down now until it is released; for a pause or a new match. */
  rearm(): void {
    this.rearmed = true;
  }

  /** Reads the pads once and returns player 1's and player 2's frames; the objects are reused. */
  poll(): readonly [InputFrame, InputFrame] | null {
    const pads = this.source();
    this.updateAssignment(pads);
    this.readSlot(this.slots[0], this.assignment[0], pads);
    this.readSlot(this.slots[1], this.assignment[1], pads);
    this.rearmed = false;
    return this.assignment[0] === null && this.assignment[1] === null ? null : this.frames;
  }

  /** Re-assigns pads to players when the set of connected pads has changed. */
  private updateAssignment(pads: ArrayLike<RawPad | null>): void {
    let mask = 0;
    for (let i = 0; i < pads.length && i <= MAX_PAD_INDEX; i++) {
      if (pads[i]?.connected === true) mask |= 1 << i;
    }
    if (mask === this.connectedMask) return;
    this.connectedMask = mask;
    const connected: number[] = [];
    for (let i = 0; i <= MAX_PAD_INDEX; i++) if ((mask & (1 << i)) !== 0) connected.push(i);
    this.assignment = assignPads(this.assignment, connected, this.compact);
  }

  /** Reads one player's pad into its output frame, or clears the frame when it has none. */
  private readSlot(slot: Slot, index: number | null, pads: ArrayLike<RawPad | null>): void {
    const pad = index === null ? null : (pads[index] ?? null);
    if (index === null || pad === null || !pad.connected) {
      slot.source = null;
      Object.assign(slot.out, NO_INPUT);
      Object.assign(slot.blocked, NO_INPUT);
      return;
    }
    padToFrame(fillSnapshot(pad, slot.snapshot), PAD_DEADZONE, slot.raw);
    if (this.rearmed || slot.source !== index) {
      blockHeld(slot.raw, slot.blocked);
      slot.source = index;
    }
    gateFrame(slot.raw, slot.blocked, slot.out);
  }
}
