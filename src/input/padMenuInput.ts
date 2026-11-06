/**
 * Lets a gamepad drive the menus and the pause button. It runs its own frame loop for the whole life
 * of the page, reads the pads, and turns presses into the same key events a keyboard sends, so every
 * screen, the quiet-window arming of its buttons and the pause flow need no pad code of their own.
 * Controls held when a menu appears stay silent until released.
 */

import { type PadSnapshot, startPressed } from './gamepad';
import { fillSnapshot, type PadSource, type RawPad } from './padInput';
import {
  createMenuPadState,
  type MenuControl,
  type MenuPadState,
  type MenuPress,
  stepMenuPad,
} from './padMenu';

const PLAYER_COUNT = 2;
const MAX_PAD_INDEX = 30;
const BACK_CODE = 'Escape';
/** A pad that is not there: nothing pressed. */
const EMPTY: PadSnapshot = { axes: [], buttons: [] };

/** Key code sent for each menu control, per player: player 1 uses WASD and J, player 2 the arrows. */
const CODES: ReadonlyArray<Readonly<Record<MenuControl, string>>> = [
  {
    up: 'KeyW',
    down: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    confirm: 'KeyJ',
    back: BACK_CODE,
    start: BACK_CODE,
  },
  {
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    confirm: 'Comma',
    back: BACK_CODE,
    start: BACK_CODE,
  },
];

/** What the menu pad reader needs from the app. */
export interface PadMenuHost {
  /** The pads the browser knows. */
  source: PadSource;
  /** True while a menu screen is showing. */
  menuShown(): boolean;
  /** True while a match exists, even paused, where Start pauses or resumes it. */
  matchRunning(): boolean;
  /** Asks the next animation frame. */
  requestFrame(callback: (nowMs: number) => void): number;
  /** Cancels a requested frame. */
  cancelFrame(handle: number): void;
  /** Delivers a key to the page as the keyboard would. */
  sendKey(code: string, repeat: boolean): void;
}

/** One player's pad state and its reusable snapshot. */
interface MenuSlot {
  state: MenuPadState;
  snapshot: PadSnapshot;
  startHeld: boolean;
}

/** Reads pads for menus and Start for the whole life of the page. */
export class PadMenuInput {
  private readonly host: PadMenuHost;
  private readonly slots: MenuSlot[] = [];
  private readonly presses: MenuPress[] = [];
  private readonly connected: RawPad[] = [];
  private handle: number | null = null;

  constructor(host: PadMenuHost) {
    this.host = host;
    for (let i = 0; i < PLAYER_COUNT; i++) {
      this.slots.push({
        state: createMenuPadState(),
        snapshot: { axes: [], buttons: [] },
        startHeld: false,
      });
    }
  }

  /** Starts the loop; calling it twice does nothing. */
  start(): void {
    if (this.handle === null) this.handle = this.host.requestFrame(this.onFrame);
  }

  /** Stops the loop. */
  dispose(): void {
    if (this.handle !== null) this.host.cancelFrame(this.handle);
    this.handle = null;
  }

  /** Reads the pads once, for the time given. Public so tests can drive it without a browser. */
  tick(nowMs: number): void {
    this.collect();
    const menu = this.host.menuShown();
    for (let player = 0; player < PLAYER_COUNT; player++) {
      this.stepPlayer(player, this.connected[player] ?? null, nowMs, menu);
    }
  }

  private readonly onFrame = (nowMs: number): void => {
    this.handle = this.host.requestFrame(this.onFrame);
    this.tick(nowMs);
  };

  /** Lists the connected pads in index order into the reused list. */
  private collect(): void {
    this.connected.length = 0;
    const pads = this.host.source();
    for (let i = 0; i < pads.length && i <= MAX_PAD_INDEX; i++) {
      const pad = pads[i];
      if (pad?.connected === true) this.connected.push(pad);
    }
  }

  /** Steps one player's pad and sends the keys it pressed. */
  private stepPlayer(player: number, pad: RawPad | null, nowMs: number, menu: boolean): void {
    const slot = this.slots[player];
    const codes = CODES[player];
    if (slot === undefined || codes === undefined) return;
    const snapshot = pad === null ? EMPTY : fillSnapshot(pad, slot.snapshot);
    const startDown = startPressed(snapshot);
    const startEdge = startDown && !slot.startHeld;
    slot.startHeld = startDown;
    this.presses.length = 0;
    stepMenuPad(slot.state, snapshot, nowMs, menu, this.presses);
    for (const press of this.presses) {
      if (press.control === 'start' && !this.host.matchRunning()) continue;
      this.host.sendKey(codes[press.control], press.repeat);
    }
    if (!menu && startEdge && this.host.matchRunning()) this.host.sendKey(codes.start, false);
  }
}
