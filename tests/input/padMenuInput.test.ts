import { describe, expect, it } from 'vitest';
import { PAD_BUTTON } from '../../src/input/gamepad';
import type { RawPad } from '../../src/input/padInput';
import { type PadMenuHost, PadMenuInput } from '../../src/input/padMenuInput';

const BUTTON_COUNT = 17;

/** A fake pad whose pressed set a test changes between ticks. */
function fakePad(index: number) {
  const pressed = new Set<number>();
  const pad: RawPad = {
    index,
    connected: true,
    axes: [0, 0],
    get buttons() {
      return Array.from({ length: BUTTON_COUNT }, (_, i) => ({ pressed: pressed.has(i) }));
    },
  };
  return { pad, pressed };
}

function rig(state: { menu: boolean; match: boolean }) {
  const pads: Array<RawPad | null> = [];
  const keys: string[] = [];
  const host: PadMenuHost = {
    source: () => pads,
    menuShown: () => state.menu,
    matchRunning: () => state.match,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    sendKey: (code, repeat) => keys.push(repeat ? `${code}*` : code),
  };
  return { input: new PadMenuInput(host), pads, keys };
}

describe('PadMenuInput', () => {
  it('sends the keys a keyboard would for the d-pad, A and B', () => {
    const { input, pads, keys } = rig({ menu: true, match: false });
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    pressed.add(PAD_BUTTON.dpadDown);
    input.tick(0);
    pressed.clear();
    pressed.add(PAD_BUTTON.a);
    input.tick(16);
    pressed.clear();
    pressed.add(PAD_BUTTON.b);
    input.tick(32);
    expect(keys).toEqual(['KeyS', 'KeyJ', 'Escape']);
  });

  it('gives the second pad the arrow keys and Comma, for a second cursor in hotseat', () => {
    const { input, pads, keys } = rig({ menu: true, match: false });
    const first = fakePad(0);
    const second = fakePad(1);
    pads.push(first.pad, second.pad);
    second.pressed.add(PAD_BUTTON.dpadRight);
    input.tick(0);
    second.pressed.clear();
    second.pressed.add(PAD_BUTTON.a);
    input.tick(16);
    expect(keys).toEqual(['ArrowRight', 'Comma']);
  });

  it('does not fire a button still held from the match when the results appear', () => {
    const mode = { menu: false, match: true };
    const { input, pads, keys } = rig(mode);
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    pressed.add(PAD_BUTTON.a);
    input.tick(0);
    mode.menu = true;
    mode.match = false;
    input.tick(16);
    input.tick(2000);
    expect(keys).toEqual([]);
    pressed.clear();
    input.tick(2016);
    pressed.add(PAD_BUTTON.a);
    input.tick(2032);
    expect(keys).toEqual(['KeyJ']);
  });

  it('sends Escape for Start during a match, once per press', () => {
    const { input, pads, keys } = rig({ menu: false, match: true });
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    input.tick(0);
    pressed.add(PAD_BUTTON.start);
    input.tick(16);
    input.tick(32);
    pressed.clear();
    input.tick(48);
    pressed.add(PAD_BUTTON.start);
    input.tick(64);
    expect(keys).toEqual(['Escape', 'Escape']);
  });

  it('sends nothing but Start while a match plays, so fighting buttons never move a menu', () => {
    const { input, pads, keys } = rig({ menu: false, match: true });
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    pressed.add(PAD_BUTTON.a);
    pressed.add(PAD_BUTTON.b);
    pressed.add(PAD_BUTTON.dpadUp);
    input.tick(0);
    input.tick(500);
    expect(keys).toEqual([]);
  });

  it('resumes from the pause menu with Start, and does not treat the held Start as a new pause', () => {
    const mode = { menu: false, match: true };
    const { input, pads, keys } = rig(mode);
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    input.tick(0);
    pressed.add(PAD_BUTTON.start);
    input.tick(16);
    mode.menu = true;
    input.tick(32);
    pressed.clear();
    input.tick(48);
    pressed.add(PAD_BUTTON.start);
    input.tick(64);
    mode.menu = false;
    input.tick(80);
    expect(keys).toEqual(['Escape', 'Escape']);
  });

  it('ignores Start on a menu when no match is running', () => {
    const { input, pads, keys } = rig({ menu: true, match: false });
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    pressed.add(PAD_BUTTON.start);
    input.tick(0);
    expect(keys).toEqual([]);
  });

  it('repeats a held direction as a key repeat', () => {
    const { input, pads, keys } = rig({ menu: true, match: false });
    const { pad, pressed } = fakePad(0);
    pads.push(pad);
    pressed.add(PAD_BUTTON.dpadDown);
    input.tick(0);
    input.tick(400);
    expect(keys).toEqual(['KeyS', 'KeyS*']);
  });
});
