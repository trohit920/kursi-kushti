import { describe, expect, it } from 'vitest';
import { KEY_LAYOUTS } from '../../src/input/keyboard';
import { controlsHint, controlsRows, keyName } from '../../src/ui/keyNames';

describe('keyName', () => {
  it.each([
    ['KeyJ', 'J'],
    ['Comma', ','],
    ['Period', '.'],
    ['Slash', '/'],
    ['Semicolon', ';'],
    ['ArrowLeft', 'Left arrow'],
    ['ArrowUp', 'Up arrow'],
    ['ShiftLeft', 'Left Shift'],
    ['ShiftRight', 'Right Shift'],
    ['Space', 'Space'],
    ['NumpadEnter', 'Numpad Enter'],
  ])('names %s as %s', (code, name) => {
    expect(keyName(code)).toBe(name);
  });
});

describe('controlsRows', () => {
  it('lists every action of a layout with all its keys', () => {
    const rows = controlsRows(KEY_LAYOUTS[0]);
    expect(rows.map((row) => row.action)).toEqual([
      'Move',
      'Jump',
      'Punch',
      'Kick',
      'Special',
      'Super',
      'Parry',
    ]);
    expect(rows[0]?.keys).toBe('W / A / S / D');
    expect(rows[1]?.keys).toBe('Space');
    expect(rows[6]?.keys).toBe('Left Shift');
  });

  it('reads the player 2 layout from its real bindings', () => {
    const rows = controlsRows(KEY_LAYOUTS[1]);
    expect(rows[0]?.keys).toBe('Up arrow / Left arrow / Down arrow / Right arrow');
    expect(rows[1]?.keys).toBe('Enter / Numpad Enter');
    expect(rows[2]?.keys).toBe(',');
    expect(rows[6]?.keys).toBe('Right Shift');
  });
});

describe('controlsHint', () => {
  it.each([0, 1] as const)('names every key of layout %i, so it follows the layout', (index) => {
    const layout = KEY_LAYOUTS[index];
    const hint = controlsHint(layout);
    for (const codes of Object.values(layout)) {
      for (const code of codes) expect(hint).toContain(keyName(code));
    }
  });

  it('follows a changed layout', () => {
    const changed = { ...KEY_LAYOUTS[0], jump: ['KeyZ'] };
    expect(controlsHint(changed)).toContain('Z jump');
    expect(controlsHint(changed)).not.toContain('Space');
  });
});
