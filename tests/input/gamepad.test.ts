import { describe, expect, it } from 'vitest';
import { type InputFrame, NO_INPUT } from '../../src/core/types';
import {
  blockHeld,
  gateFrame,
  PAD_BUTTON,
  PAD_DEADZONE,
  type PadSnapshot,
  padToFrame,
  startPressed,
} from '../../src/input/gamepad';

const BUTTON_COUNT = 17;

function snapshot(axes: number[], pressed: number[] = []): PadSnapshot {
  const buttons = Array.from({ length: BUTTON_COUNT }, (_, index) => pressed.includes(index));
  return { axes, buttons };
}

describe('padToFrame', () => {
  it('yields NO_INPUT for empty axes and no buttons', () => {
    expect(padToFrame({ axes: [], buttons: [] })).toEqual(NO_INPUT);
  });

  it('treats missing buttons as released', () => {
    expect(padToFrame({ axes: [0, 0], buttons: [true] })).toEqual({ ...NO_INPUT, jump: true });
  });

  it.each([
    ['A', PAD_BUTTON.a, 'jump'],
    ['X', PAD_BUTTON.x, 'punch'],
    ['Y', PAD_BUTTON.y, 'kick'],
    ['B', PAD_BUTTON.b, 'special'],
    ['RT', PAD_BUTTON.rightTrigger, 'super'],
    ['LT', PAD_BUTTON.leftTrigger, 'parry'],
    ['RB', PAD_BUTTON.rightBumper, 'parry'],
    ['d-pad up', PAD_BUTTON.dpadUp, 'up'],
    ['d-pad down', PAD_BUTTON.dpadDown, 'down'],
    ['d-pad left', PAD_BUTTON.dpadLeft, 'left'],
    ['d-pad right', PAD_BUTTON.dpadRight, 'right'],
  ] as const)('maps %s to %s', (_label, index, field) => {
    expect(padToFrame(snapshot([0, 0], [index]))).toEqual({ ...NO_INPUT, [field]: true });
  });

  it('does not map Start or Back to a fighting action', () => {
    expect(padToFrame(snapshot([0, 0], [PAD_BUTTON.start, PAD_BUTTON.back]))).toEqual(NO_INPUT);
  });

  it('respects the dead zone on the stick', () => {
    expect(padToFrame(snapshot([PAD_DEADZONE, -PAD_DEADZONE]))).toEqual(NO_INPUT);
    expect(padToFrame(snapshot([0.29, 0.29]))).toEqual(NO_INPUT);
    expect(padToFrame(snapshot([0.31, 0]))).toEqual({ ...NO_INPUT, right: true });
  });

  it('maps stick directions with up as negative y, and diagonals', () => {
    expect(padToFrame(snapshot([-1, -1]))).toEqual({ ...NO_INPUT, left: true, up: true });
    expect(padToFrame(snapshot([1, 1]))).toEqual({ ...NO_INPUT, right: true, down: true });
  });

  it('takes a custom dead zone', () => {
    expect(padToFrame(snapshot([0.5, 0]), 0.6)).toEqual(NO_INPUT);
  });

  it('writes into a given frame and returns it', () => {
    const out: InputFrame = { ...NO_INPUT, kick: true };
    const result = padToFrame(snapshot([0, 0], [PAD_BUTTON.a]), PAD_DEADZONE, out);
    expect(result).toBe(out);
    expect(out).toEqual({ ...NO_INPUT, jump: true });
  });
});

describe('startPressed', () => {
  it('reads the Start button only', () => {
    expect(startPressed(snapshot([], [PAD_BUTTON.start]))).toBe(true);
    expect(startPressed(snapshot([], [PAD_BUTTON.a]))).toBe(false);
    expect(startPressed({ axes: [], buttons: [] })).toBe(false);
  });
});

describe('held-input gate', () => {
  it('blocks a control held when the gate was set until it is released', () => {
    const blocked: InputFrame = { ...NO_INPUT };
    blockHeld({ ...NO_INPUT, jump: true, left: true }, blocked);
    const out: InputFrame = { ...NO_INPUT };
    expect(gateFrame({ ...NO_INPUT, jump: true, left: true, punch: true }, blocked, out)).toEqual({
      ...NO_INPUT,
      punch: true,
    });
    expect(gateFrame({ ...NO_INPUT, left: true }, blocked, out)).toEqual(NO_INPUT);
    expect(gateFrame({ ...NO_INPUT, jump: true }, blocked, out)).toEqual({
      ...NO_INPUT,
      jump: true,
    });
  });

  it('lets a control through once it has been released and pressed again', () => {
    const blocked: InputFrame = { ...NO_INPUT, parry: true };
    const out: InputFrame = { ...NO_INPUT };
    expect(gateFrame({ ...NO_INPUT, parry: true }, blocked, out).parry).toBe(false);
    expect(gateFrame(NO_INPUT, blocked, out).parry).toBe(false);
    expect(gateFrame({ ...NO_INPUT, parry: true }, blocked, out).parry).toBe(true);
  });
});
