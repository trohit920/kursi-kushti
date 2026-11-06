import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/core/types';
import { PAD_BUTTON } from '../../src/input/gamepad';
import { PadInput, type RawPad } from '../../src/input/padInput';

const BUTTON_COUNT = 17;

/** A fake pad whose state a test changes between polls. */
function fakePad(
  index: number,
): RawPad & { pressed: Set<number>; axes: number[]; connected: boolean } {
  const state = { index, connected: true, axes: [0, 0], pressed: new Set<number>() };
  return Object.defineProperty(state, 'buttons', {
    get: () => Array.from({ length: BUTTON_COUNT }, (_, i) => ({ pressed: state.pressed.has(i) })),
  }) as never;
}

function rig(compact: boolean) {
  const pads: Array<ReturnType<typeof fakePad> | null> = [];
  const input = new PadInput(compact, () => pads);
  return { pads, input };
}

describe('PadInput', () => {
  it('reports no input with no pads', () => {
    const { input } = rig(false);
    const [first, second] = input.poll();
    expect(first).toEqual(NO_INPUT);
    expect(second).toEqual(NO_INPUT);
  });

  it('holds back a button that was down when the match started, until it is released', () => {
    const { pads, input } = rig(false);
    const pad = fakePad(0);
    pads.push(pad);
    pad.pressed.add(PAD_BUTTON.a);
    expect(input.poll()[0].jump).toBe(false);
    expect(input.poll()[0].jump).toBe(false);
    pad.pressed.delete(PAD_BUTTON.a);
    expect(input.poll()[0].jump).toBe(false);
    pad.pressed.add(PAD_BUTTON.a);
    expect(input.poll()[0].jump).toBe(true);
  });

  it('gives player 1 the first pad and player 2 the second', () => {
    const { pads, input } = rig(false);
    pads.push(fakePad(0), fakePad(1));
    input.poll();
    pads[0]?.pressed.add(PAD_BUTTON.x);
    pads[1]?.pressed.add(PAD_BUTTON.y);
    const [first, second] = input.poll();
    expect(first).toEqual({ ...NO_INPUT, punch: true });
    expect(second).toEqual({ ...NO_INPUT, kick: true });
  });

  it('gives no input at once when a pad disconnects mid-hold', () => {
    const { pads, input } = rig(false);
    const pad = fakePad(0);
    pads.push(pad);
    input.poll();
    pad.pressed.add(PAD_BUTTON.x);
    pad.axes[0] = 1;
    expect(input.poll()[0]).toEqual({ ...NO_INPUT, punch: true, right: true });
    pads[0] = null;
    expect(input.poll()[0]).toEqual(NO_INPUT);
  });

  it('leaves nothing stuck when the pad comes back with buttons still down', () => {
    const { pads, input } = rig(false);
    const pad = fakePad(0);
    pads.push(pad);
    input.poll();
    pad.pressed.add(PAD_BUTTON.x);
    expect(input.poll()[0].punch).toBe(true);
    pads[0] = null;
    input.poll();
    pads[0] = pad;
    expect(input.poll()[0].punch).toBe(false);
    pad.pressed.delete(PAD_BUTTON.x);
    input.poll();
    pad.pressed.add(PAD_BUTTON.x);
    expect(input.poll()[0].punch).toBe(true);
  });

  it('holds back what is down after a rearm, as at a resume', () => {
    const { pads, input } = rig(false);
    const pad = fakePad(0);
    pads.push(pad);
    input.poll();
    pad.pressed.add(PAD_BUTTON.rightTrigger);
    expect(input.poll()[0].super).toBe(true);
    input.rearm();
    expect(input.poll()[0].super).toBe(false);
  });

  it('moves a lone second pad to player 1 when only one person plays', () => {
    const { pads, input } = rig(true);
    pads[1] = fakePad(1);
    input.poll();
    pads[1]?.pressed.add(PAD_BUTTON.b);
    expect(input.poll()[0].special).toBe(true);
  });

  it('ignores a pad that is listed but not connected', () => {
    const { pads, input } = rig(false);
    const pad = fakePad(0);
    pad.connected = false;
    pad.pressed.add(PAD_BUTTON.x);
    pads.push(pad);
    expect(input.poll()[0]).toEqual(NO_INPUT);
  });
});
