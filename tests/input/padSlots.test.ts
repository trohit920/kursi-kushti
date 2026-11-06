import { describe, expect, it } from 'vitest';
import { assignPads, type PadAssignment } from '../../src/input/padSlots';

const EMPTY: PadAssignment = [null, null];

describe('assignPads', () => {
  it('gives a single pad to player one, whatever its index', () => {
    expect(assignPads(EMPTY, [1], false)).toEqual([1, null]);
    expect(assignPads(EMPTY, [0], false)).toEqual([0, null]);
  });

  it('gives two pads to players one and two in index order', () => {
    expect(assignPads(EMPTY, [1, 0], false)).toEqual([0, 1]);
  });

  it('ignores a third pad', () => {
    expect(assignPads(EMPTY, [0, 1, 2], false)).toEqual([0, 1]);
  });

  it('keeps each person on their pad when the other one leaves', () => {
    expect(assignPads([0, 1], [1], false)).toEqual([null, 1]);
  });

  it('puts a returning pad in the free slot', () => {
    expect(assignPads([null, 1], [0, 1], false)).toEqual([0, 1]);
  });

  it('compacts toward player one when only one person can play', () => {
    expect(assignPads([0, 1], [1], true)).toEqual([1, null]);
  });

  it('is empty with no pads', () => {
    expect(assignPads([0, 1], [], false)).toEqual(EMPTY);
  });
});
