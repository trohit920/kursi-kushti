import { describe, expect, it } from 'vitest';
import { type InputFrame, NO_INPUT } from '../../src/core/types';
import { mergeFrames } from '../../src/input/merge';

const frame = (patch: Partial<InputFrame>): InputFrame => ({ ...NO_INPUT, ...patch });

describe('mergeFrames', () => {
  it('returns NO_INPUT values for no frames', () => {
    expect(mergeFrames()).toEqual(NO_INPUT);
  });

  it('ORs every field across the frames', () => {
    const merged = mergeFrames(
      frame({ left: true, punch: true }),
      frame({ punch: true, jump: true }),
      frame({ parry: true }),
    );
    expect(merged).toEqual(frame({ left: true, punch: true, jump: true, parry: true }));
  });

  it('keeps opposite directions both held, as the keyboard path does', () => {
    expect(mergeFrames(frame({ left: true }), frame({ right: true }))).toEqual(
      frame({ left: true, right: true }),
    );
  });

  it('returns a new object and leaves its inputs alone', () => {
    const first = frame({ kick: true });
    const merged = mergeFrames(first, NO_INPUT);
    expect(merged).not.toBe(first);
    expect(merged).not.toBe(NO_INPUT);
    expect(NO_INPUT.kick).toBe(false);
    expect(first).toEqual(frame({ kick: true }));
  });
});
