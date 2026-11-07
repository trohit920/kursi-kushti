/**
 * The on-screen controls of a 2 Players match on touch: one full set per player, left and right, each
 * feeding its own key layout, so the game still reads one input path and a finger can only act for the
 * player whose controls it landed on. CSS shows them only in touch mode, which follows the last pointer.
 */

import { KEY_LAYOUTS, type KeyboardInput } from '../input/keyboard';
import { type ReadyKeys, ScreenKeys } from './screenKeys';

const ROOT_ID = 'screen-keys';
const ROOT_CLASS = 'duo';

/** Both players' controls. */
export class DuoKeys {
  private readonly root = document.createElement('div');
  private readonly players: readonly [ScreenKeys, ScreenKeys];

  constructor(parent: HTMLElement, keyboard: KeyboardInput) {
    this.root.id = ROOT_ID;
    this.root.className = ROOT_CLASS;
    this.players = [
      new ScreenKeys(this.root, keyboard, KEY_LAYOUTS[0], 'duo-player player-0'),
      new ScreenKeys(this.root, keyboard, KEY_LAYOUTS[1], 'duo-player player-1'),
    ];
    parent.append(this.root);
  }

  /** Shows or hides both sets, lights what each player holds and what each has ready. */
  update(visible: boolean, ready: readonly [ReadyKeys, ReadyKeys]): void {
    this.players[0].update(visible, ready[0]);
    this.players[1].update(visible, ready[1]);
  }

  /** Lets go of every finger and removes both sets. */
  dispose(): void {
    this.players[0].dispose();
    this.players[1].dispose();
    this.root.remove();
  }
}
