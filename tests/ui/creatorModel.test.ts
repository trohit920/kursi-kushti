import { describe, expect, it } from 'vitest';
import { choicesOfVisual, sanitizeCustomSpec } from '../../src/core/customFighter';
import { FIGHTERS } from '../../src/core/data/fighters';
import {
  CREATOR_ROWS,
  creatorKeyAction,
  DEFAULT_STYLE,
  draftChanged,
  draftFrom,
  draftProblem,
  draftToSpec,
  moveRow,
  NAME_MISSING,
  optionOf,
  type RowKey,
  setOption,
  stepOption,
} from '../../src/ui/creatorModel';

const CHOICE_ROWS = CREATOR_ROWS.filter((row) => row.key !== 'name');

describe('creator rows', () => {
  it('has a name row first and unique keys', () => {
    expect(CREATOR_ROWS[0]?.key).toBe('name');
    expect(new Set(CREATOR_ROWS.map((row) => row.key)).size).toBe(CREATOR_ROWS.length);
  });

  it('gives every choice row at least two options with unique ids', () => {
    for (const row of CHOICE_ROWS) {
      expect(row.options.length).toBeGreaterThanOrEqual(2);
      expect(new Set(row.options.map((option) => option.id)).size).toBe(row.options.length);
    }
  });

  it('draws colour rows as swatches with a colour for each option', () => {
    for (const row of CREATOR_ROWS.filter((candidate) => candidate.kind === 'swatches')) {
      for (const option of row.options) expect(option.swatch).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('offers one style per roster fighter, named by its archetype', () => {
    const style = CREATOR_ROWS.find((row) => row.key === 'style');
    expect(style?.options.map((option) => option.id)).toEqual(Object.keys(FIGHTERS));
    expect(new Set(style?.options.map((option) => option.label)).size).toBe(
      Object.keys(FIGHTERS).length,
    );
  });

  it('puts every hair style but the two under headwear on the hair row', () => {
    const hair = CREATOR_ROWS.find((row) => row.key === 'hair');
    const ids = hair?.options.map((option) => option.id) ?? [];
    expect(ids).not.toContain('underCap');
    expect(ids).not.toContain('hooded');
  });
});

describe('draft', () => {
  it('starts empty on the default style', () => {
    const draft = draftFrom(null);
    expect(draft.name).toBe('');
    expect(draft.style).toBe(DEFAULT_STYLE);
  });

  it('starts from a saved fighter with its name, style and choices', () => {
    const made = draftToSpec(setOption(draftFrom(null), 'hair', 'mane'), 'custom-aaaa');
    expect(made).toBeNull();
    const draft = { ...draftFrom(null), name: 'Zed', style: 'cyber' };
    const spec = draftToSpec(setOption(draft, 'hair', 'mane'), 'custom-aaaa');
    expect(spec).not.toBeNull();
    const again = draftFrom(spec);
    expect(again.name).toBe('Zed');
    expect(again.style).toBe('cyber');
    expect(again.choices.hair).toBe('mane');
  });

  it.each(CHOICE_ROWS.map((row) => [row.key] as const))(
    'steps %s through every option and back to the start',
    (key) => {
      const row = CHOICE_ROWS.find((candidate) => candidate.key === key);
      const start = draftFrom(null);
      let draft = start;
      const seen: string[] = [];
      for (let i = 0; i < (row?.options.length ?? 0); i++) {
        seen.push(optionOf(draft, key as Exclude<RowKey, 'name'>));
        draft = stepOption(draft, key as Exclude<RowKey, 'name'>, 1);
      }
      expect(new Set(seen).size).toBe(row?.options.length);
      expect(draft).toEqual(start);
    },
  );

  it('wraps backwards from the first option to the last', () => {
    const draft = stepOption(setOption(draftFrom(null), 'build', 'slim'), 'build', -1);
    expect(optionOf(draft, 'build')).toBe('tall');
  });

  it('ignores an option that is not on the row, and never mutates the draft', () => {
    const draft = Object.freeze({
      ...draftFrom(null),
      choices: Object.freeze(draftFrom(null).choices),
    });
    expect(setOption(draft, 'hair', 'hooded')).toBe(draft);
    expect(setOption(draft, 'style', 'ghost')).toBe(draft);
    expect(stepOption(draft, 'skin', 1)).not.toBe(draft);
  });

  it('turns every row of a stepped draft into a spec the sanitiser accepts', () => {
    let draft = { ...draftFrom(null), name: 'Zed' };
    for (const row of CHOICE_ROWS) draft = stepOption(draft, row.key as Exclude<RowKey, 'name'>, 1);
    const spec = draftToSpec(draft, 'custom-0abc');
    expect(sanitizeCustomSpec(JSON.parse(JSON.stringify(spec)))).toEqual(spec);
    expect(choicesOfVisual(spec?.visual)).toEqual(draft.choices);
  });

  it('wants a name before it can be saved, and cleans the name it saves', () => {
    expect(draftProblem(draftFrom(null))).toBe(NAME_MISSING);
    expect(draftProblem({ ...draftFrom(null), name: ' \u0001 ' })).toBe(NAME_MISSING);
    const spec = draftToSpec({ ...draftFrom(null), name: '  Zed\u0000  ' }, 'custom-0abc');
    expect(spec?.name).toBe('Zed');
    expect(draftProblem({ ...draftFrom(null), name: 'Zed' })).toBeNull();
  });
});

describe('moveRow', () => {
  it.each([
    [0, 1, 1],
    [0, -1, CREATOR_ROWS.length - 1],
    [CREATOR_ROWS.length - 1, 1, 0],
    [3, -1, 2],
  ])('from row %i by %i lands on %i', (row, delta, expected) => {
    expect(moveRow(row, delta)).toBe(expected);
  });
});

describe('creatorKeyAction', () => {
  it.each([
    ['ArrowLeft', { kind: 'step', delta: -1 }],
    ['KeyA', { kind: 'step', delta: -1 }],
    ['ArrowRight', { kind: 'step', delta: 1 }],
    ['KeyD', { kind: 'step', delta: 1 }],
    ['ArrowUp', { kind: 'row', delta: -1 }],
    ['KeyW', { kind: 'row', delta: -1 }],
    ['ArrowDown', { kind: 'row', delta: 1 }],
    ['KeyS', { kind: 'row', delta: 1 }],
    ['Enter', { kind: 'save' }],
    ['Escape', { kind: 'back' }],
  ])('maps %s outside a text field', (code, action) => {
    expect(creatorKeyAction(code, false)).toEqual(action);
  });

  it.each(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyZ'])(
    'leaves %s to the text in a text field',
    (code) => {
      expect(creatorKeyAction(code, true)).toBeNull();
    },
  );

  it.each([
    ['ArrowUp', { kind: 'row', delta: -1 }],
    ['ArrowDown', { kind: 'row', delta: 1 }],
    ['Enter', { kind: 'save' }],
    ['Escape', { kind: 'back' }],
  ])('still maps %s in a text field', (code, action) => {
    expect(creatorKeyAction(code, true)).toEqual(action);
  });

  it('ignores unrelated keys', () => {
    expect(creatorKeyAction('KeyQ', false)).toBeNull();
    expect(creatorKeyAction('Tab', false)).toBeNull();
  });
});

describe('draftChanged', () => {
  it('is false for an untouched draft and true after any edit', () => {
    const start = draftFrom(null);
    expect(draftChanged(start, draftFrom(null))).toBe(false);
    expect(draftChanged(start, { ...start, name: 'Tez' })).toBe(true);
    expect(draftChanged(start, setOption(start, 'style', 'cyber'))).toBe(true);
    const row = CREATOR_ROWS.find((candidate) => candidate.key === 'hair');
    const other = row?.options.find((option) => option.id !== optionOf(start, 'hair'));
    expect(draftChanged(start, setOption(start, 'hair', other?.id ?? ''))).toBe(true);
  });

  it('is false again when an edit is undone', () => {
    const start = draftFrom(null);
    const edited = stepOption(start, 'hair', 1);
    expect(draftChanged(start, edited)).toBe(true);
    expect(draftChanged(start, stepOption(edited, 'hair', -1))).toBe(false);
  });
});
