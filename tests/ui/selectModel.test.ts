import { describe, expect, it } from 'vitest';
import {
  type CustomFighterSpec,
  defaultChoices,
  visualFromChoices,
} from '../../src/core/customFighter';
import { getFighterDef } from '../../src/core/data/fighters';
import { defaultSave, type SaveData, STARTER_FIGHTER_IDS } from '../../src/core/progression';
import {
  buyTarget,
  canConfirm,
  confirmSelect,
  createSelect,
  isCreateSlot,
  isSelectComplete,
  moveSelect,
  pointSelect,
  ROSTER_IDS,
  randomUnlockedSlot,
  resolveFighters,
  rosterColumns,
  type SelectState,
  selectKeyAction,
  selectModel,
  slotFighter,
  slotLayout,
  undoConfirm,
} from '../../src/ui/selectModel';

const LOCKED_ID = 'gavel';
const LOCKED_SLOT = ROSTER_IDS.indexOf(LOCKED_ID);
const STARTER_SLOT = ROSTER_IDS.indexOf('mody');
const RANDOM_SLOT = ROSTER_IDS.length + 1;

/** A save holding the given approval and nothing else unlocked. */
function saveWith(approval: number): SaveData {
  return { ...defaultSave(), approval };
}

/** A hotseat state with both cursors on the given slots. */
function hotseatAt(first: number, second: number): SelectState {
  return pointSelect(pointSelect(createSelect('hotseat', defaultSave()), 0, first), 1, second);
}

describe('randomUnlockedSlot', () => {
  it.each([0, 1, 5, 6, 13, 1000])('lands on an unlocked fighter for draw %i', (draw) => {
    const save = defaultSave();
    const slot = randomUnlockedSlot(save, draw);
    expect(save.unlocked).toContain(slotFighter(slotLayout(save), slot));
  });

  it('can reach every unlocked fighter and nobody locked', () => {
    const save = defaultSave();
    const slots = new Set(
      Array.from({ length: save.unlocked.length }, (_, i) => randomUnlockedSlot(save, i)),
    );
    expect(slots.size).toBe(save.unlocked.length);
  });
});

describe('selectModel', () => {
  it('lists all 14 fighters once, with copy from data', () => {
    const { entries } = selectModel(defaultSave(), 0);
    expect(entries.map((entry) => entry.id).sort()).toEqual([...ROSTER_IDS].sort());
    expect(entries).toHaveLength(14);
    const mody = entries.find((entry) => entry.id === 'mody');
    expect(mody?.name).toBe('Mitron Mody');
    expect(mody?.tileLabel).toBe('Mody');
    expect(mody?.archetype).toBe('Rally Showman');
    expect(mody?.passiveName).toBe('On a Roll');
    expect(mody?.specialName).toBe('Rally Wave');
    expect(mody?.superName).toBe('Mega Rally');
    for (const entry of entries) {
      const def = getFighterDef(entry.id);
      expect(entry.passiveName).toBe(def.passiveName);
      expect(entry.passiveLine).toBe(def.passiveLine);
      expect(entry.passiveLine.length).toBeGreaterThan(0);
      expect(entry.specialName.length).toBeGreaterThan(0);
      expect(entry.superName.length).toBeGreaterThan(0);
    }
  });

  it('marks exactly the non-starters as locked, with their cost', () => {
    const { entries } = selectModel(defaultSave(), 0);
    const locked = entries.filter((entry) => entry.locked).map((entry) => entry.id);
    expect(locked.sort()).toEqual([
      'anna',
      'camera',
      'cyber',
      'gavel',
      'palti',
      'ribbon',
      'shaw',
      'tez',
    ]);
    for (const id of STARTER_FIGHTER_IDS) {
      expect(entries.find((entry) => entry.id === id)?.locked).toBe(false);
    }
    expect(entries.find((entry) => entry.id === LOCKED_ID)?.cost).toBe(300);
    expect(entries.find((entry) => entry.id === 'mody')?.cost).toBe(0);
  });

  it.each([
    [0, false],
    [299, false],
    [300, true],
    [5000, true],
  ])('with %i approval a 300 fighter affordable is %s', (approval, affordable) => {
    const entry = selectModel(saveWith(approval), LOCKED_SLOT).highlighted;
    expect(entry?.id).toBe(LOCKED_ID);
    expect(entry?.affordable).toBe(affordable);
  });

  it('never calls an unlocked fighter locked or affordable', () => {
    const save = { ...saveWith(5000), unlocked: [...STARTER_FIGHTER_IDS, LOCKED_ID] };
    const entry = selectModel(save, LOCKED_SLOT).highlighted;
    expect(entry?.locked).toBe(false);
    expect(entry?.affordable).toBe(false);
  });

  it.each([
    [0, 0],
    [13, 13],
    [14, 14],
    [15, 0],
    [-1, 14],
    [-16, 14],
    [29, 14],
  ])('wraps cursor %i to %i', (cursor, wrapped) => {
    expect(selectModel(defaultSave(), cursor).cursor).toBe(wrapped);
  });
});

describe('select state', () => {
  it('wraps the cursor in both directions', () => {
    const start = pointSelect(createSelect('hotseat', defaultSave()), 0, 0);
    const back = moveSelect(start, 0, -1);
    expect(back.cursors[0]).toBe(ROSTER_IDS.length);
    expect(moveSelect(back, 0, 1).cursors[0]).toBe(0);
  });

  it('moves one hotseat player without touching the other', () => {
    const start = hotseatAt(0, 3);
    const moved = moveSelect(start, 1, 1);
    expect(moved.cursors).toEqual([0, 4]);
  });

  it('never mutates the state it is given', () => {
    const start = hotseatAt(0, 3);
    moveSelect(start, 0, 1);
    confirmSelect(start, defaultSave(), 0);
    expect(start.cursors).toEqual([0, 3]);
    expect(start.confirmed).toEqual([false, false]);
  });

  it('blocks picking a locked fighter, even when affordable', () => {
    const start = pointSelect(createSelect('ai', defaultSave()), 0, LOCKED_SLOT);
    expect(canConfirm(start, saveWith(9999), 0)).toBe(false);
    expect(confirmSelect(start, saveWith(9999), 0).confirmed[0]).toBe(false);
  });

  it('blocks a hotseat player 2 from a locked fighter too', () => {
    const start = hotseatAt(0, LOCKED_SLOT);
    expect(canConfirm(start, defaultSave(), 1)).toBe(false);
  });

  it('allows the fighter once it is unlocked', () => {
    const start = pointSelect(createSelect('ai', defaultSave()), 0, LOCKED_SLOT);
    const save = { ...defaultSave(), unlocked: [...STARTER_FIGHTER_IDS, LOCKED_ID] };
    expect(confirmSelect(start, save, 0).confirmed[0]).toBe(true);
  });

  it('allows both hotseat players the same fighter', () => {
    const save = defaultSave();
    const both = confirmSelect(
      confirmSelect(hotseatAt(STARTER_SLOT, STARTER_SLOT), save, 0),
      save,
      1,
    );
    expect(isSelectComplete(both)).toBe(true);
    expect(resolveFighters(both, 0)).toEqual(['mody', 'mody']);
  });

  it('lets hotseat players confirm in either order', () => {
    const save = defaultSave();
    const secondFirst = confirmSelect(hotseatAt(0, 1), save, 1);
    expect(secondFirst.confirmed).toEqual([false, true]);
    expect(isSelectComplete(secondFirst)).toBe(false);
    expect(moveSelect(secondFirst, 1, 1).cursors[1]).toBe(1);
  });

  it('asks the AI player for a fighter first, then the opponent', () => {
    const save = defaultSave();
    const start = createSelect('ai', defaultSave());
    expect(canConfirm(start, save, 1)).toBe(false);
    expect(moveSelect(start, 1, 1)).toEqual(start);
    const second = confirmSelect(start, save, 0);
    expect(second.confirmed).toEqual([true, false]);
    expect(moveSelect(second, 0, 1).cursors[0]).toBe(second.cursors[0]);
  });

  it('defaults the AI opponent to the random slot', () => {
    const start = createSelect('ai', defaultSave());
    expect(start.cursors[1]).toBe(RANDOM_SLOT);
    expect(slotFighter(start.layout, RANDOM_SLOT)).toBeNull();
    const second = confirmSelect(start, defaultSave(), 0);
    expect(moveSelect(second, 1, 1).cursors[1]).toBe(0);
    expect(moveSelect(second, 1, -1).cursors[1]).toBe(RANDOM_SLOT - 1);
  });

  it('lets the AI use a locked fighter as the chosen opponent', () => {
    const save = defaultSave();
    const second = pointSelect(
      confirmSelect(createSelect('ai', defaultSave()), save, 0),
      1,
      LOCKED_SLOT,
    );
    expect(canConfirm(second, save, 1)).toBe(true);
    const done = confirmSelect(second, save, 1);
    expect(isSelectComplete(done)).toBe(true);
    expect(resolveFighters(done, 0)[1]).toBe(LOCKED_ID);
  });

  it('draws a random opponent from the whole roster, never the player fighter', () => {
    const save = defaultSave();
    const done = confirmSelect(confirmSelect(createSelect('ai', defaultSave()), save, 0), save, 1);
    const seen = new Set<string>();
    for (let draw = 0; draw < ROSTER_IDS.length * 2; draw++) {
      seen.add(resolveFighters(done, draw)[1]);
    }
    expect(seen.has(LOCKED_ID)).toBe(true);
    expect(seen.has(ROSTER_IDS[done.cursors[0]] ?? '')).toBe(false);
    expect(seen.size).toBe(ROSTER_IDS.length - 1);
  });

  it('undoes the latest confirmation, and reports when there is nothing left to undo', () => {
    const save = defaultSave();
    const start = createSelect('ai', defaultSave());
    const done = confirmSelect(confirmSelect(start, save, 0), save, 1);
    const once = undoConfirm(done);
    expect(once?.confirmed).toEqual([true, false]);
    const twice = once === null ? null : undoConfirm(once);
    expect(twice?.confirmed).toEqual([false, false]);
    expect(undoConfirm(start)).toBeNull();
  });
});

describe('buyTarget', () => {
  it('offers the highlighted locked fighter when affordable', () => {
    const start = pointSelect(createSelect('ai', defaultSave()), 0, LOCKED_SLOT);
    expect(buyTarget(start, saveWith(300))).toBe(LOCKED_ID);
    expect(buyTarget(start, saveWith(299))).toBeNull();
  });

  it('offers nothing for an AI opponent, who needs no unlock', () => {
    const save = saveWith(5000);
    const second = pointSelect(
      confirmSelect(createSelect('ai', defaultSave()), save, 0),
      1,
      LOCKED_SLOT,
    );
    expect(buyTarget(second, save)).toBeNull();
  });

  it('serves hotseat player 2 when player 1 is not on a locked fighter', () => {
    expect(buyTarget(hotseatAt(STARTER_SLOT, LOCKED_SLOT), saveWith(300))).toBe(LOCKED_ID);
  });
});

describe('buyTarget for one side', () => {
  const RETAKE_SLOT = ROSTER_IDS.indexOf('palti');

  it('buys for the side whose button was pressed when both are on locked fighters', () => {
    const state = hotseatAt(LOCKED_SLOT, RETAKE_SLOT);
    expect(buyTarget(state, saveWith(500), 1)).toBe('palti');
    expect(buyTarget(state, saveWith(500), 0)).toBe(LOCKED_ID);
    expect(buyTarget(state, saveWith(500))).toBe(LOCKED_ID);
  });

  it('offers nothing when that side is not on a locked fighter', () => {
    expect(buyTarget(hotseatAt(STARTER_SLOT, LOCKED_SLOT), saveWith(500), 0)).toBeNull();
  });
});

describe('selectKeyAction', () => {
  const ai = createSelect('ai', defaultSave());
  const seat = createSelect('hotseat', defaultSave());

  it.each([
    ['KeyA', 0, -1],
    ['KeyD', 0, 1],
    ['ArrowLeft', 1, -1],
    ['ArrowRight', 1, 1],
  ])('hotseat maps %s to player %i moving %i', (code, side, delta) => {
    expect(selectKeyAction(code, seat)).toEqual({ kind: 'move', side, delta });
  });

  it.each([
    ['KeyJ', 0],
    ['Comma', 1],
  ])('hotseat maps %s to confirming player %i', (code, side) => {
    expect(selectKeyAction(code, seat)).toEqual({ kind: 'confirm', side });
  });

  it.each(['KeyA', 'ArrowLeft'])('versus AI lets %s move the player choosing', (code) => {
    expect(selectKeyAction(code, ai)).toEqual({ kind: 'move', side: 0, delta: -1 });
    const second = confirmSelect(ai, defaultSave(), 0);
    expect(selectKeyAction(code, second)).toEqual({ kind: 'move', side: 1, delta: -1 });
  });

  it.each(['KeyJ', 'Enter', 'Space'])('versus AI confirms with %s', (code) => {
    expect(selectKeyAction(code, ai)).toEqual({ kind: 'confirm', side: 0 });
  });

  it('maps back and buy, and ignores other keys', () => {
    expect(selectKeyAction('Escape', ai)).toEqual({ kind: 'back' });
    expect(selectKeyAction('KeyB', seat)).toEqual({ kind: 'buy' });
    expect(selectKeyAction('KeyQ', ai)).toBeNull();
    expect(selectKeyAction('Comma', ai)).toBeNull();
  });
});

/** A saved custom fighter for the tests; the look is the creator's default. */
function customSpec(id: string, name: string): CustomFighterSpec {
  return { id, name, style: 'mody', visual: visualFromChoices(defaultChoices()) };
}

/** A default save holding the given custom fighters. */
function saveWithCustoms(...specs: CustomFighterSpec[]): SaveData {
  return { ...defaultSave(), customFighters: specs };
}

describe('hotseat start', () => {
  it.each(ROSTER_IDS.map((id, slot) => [id, slot] as const))(
    'starts the second cursor on an unlocked fighter when the first is on %s',
    (_id, first) => {
      const save = defaultSave();
      const second = createSelect('hotseat', save, first).cursors[1];
      expect(save.unlocked).toContain(slotFighter(slotLayout(save), second));
    },
  );

  it('skips a locked neighbour but still starts next to the first when it can', () => {
    const save = defaultSave();
    expect(createSelect('hotseat', save, STARTER_SLOT).cursors[1]).toBe(STARTER_SLOT + 1);
    const maya = ROSTER_IDS.indexOf('maya');
    expect(slotFighter(slotLayout(save), createSelect('hotseat', save, maya).cursors[1])).toBe(
      'mody',
    );
  });

  it('can start the second cursor on a custom fighter, which is always unlocked', () => {
    const save = saveWithCustoms(customSpec('custom-aaaa', 'Zed'));
    const last = ROSTER_IDS.indexOf('maya');
    const second = createSelect('hotseat', save, last).cursors[1];
    expect(slotFighter(slotLayout(save), second)).not.toBeNull();
    expect(save.unlocked.includes('custom-aaaa')).toBe(false);
  });
});

describe('custom fighters on select', () => {
  const save = saveWithCustoms(customSpec('custom-aaaa', 'Zed'), customSpec('custom-bbbb', 'Yan'));

  it('lays out roster, customs, the create tile, then the random slot', () => {
    const layout = slotLayout(save);
    expect(layout.fighterIds).toEqual([...ROSTER_IDS, 'custom-aaaa', 'custom-bbbb']);
    expect(layout.createSlot).toBe(ROSTER_IDS.length + 2);
    expect(layout.randomSlot).toBe(layout.createSlot + 1);
  });

  it('shows a custom fighter unlocked, free, named by its spec and fighting like its style', () => {
    const entry = selectModel(save, ROSTER_IDS.length).highlighted;
    expect(entry?.id).toBe('custom-aaaa');
    expect(entry?.name).toBe('Zed');
    expect(entry?.tileLabel).toBe('Zed');
    expect(entry?.locked).toBe(false);
    expect(entry?.affordable).toBe(false);
    expect(entry?.cost).toBe(0);
    expect(entry?.archetype).toBe('Rally Showman');
    expect(entry?.specialName).toBe('Rally Wave');
  });

  it('shows nothing highlighted on the create tile, which cannot be confirmed', () => {
    const layout = slotLayout(save);
    expect(selectModel(save, layout.createSlot).highlighted).toBeNull();
    const state = pointSelect(createSelect('ai', save), 0, layout.createSlot);
    expect(isCreateSlot(state, layout.createSlot)).toBe(true);
    expect(canConfirm(state, save, 0)).toBe(false);
    expect(buyTarget(state, save)).toBeNull();
  });

  it('lets each hotseat player pick a custom fighter', () => {
    const state = createSelect('hotseat', save);
    const picked = pointSelect(pointSelect(state, 0, ROSTER_IDS.length), 1, ROSTER_IDS.length + 1);
    const done = confirmSelect(confirmSelect(picked, save, 0), save, 1);
    expect(isSelectComplete(done)).toBe(true);
    expect(resolveFighters(done, 0)).toEqual(['custom-aaaa', 'custom-bbbb']);
  });

  it('never draws a custom fighter as the random opponent', () => {
    const picked = pointSelect(createSelect('ai', save), 0, ROSTER_IDS.length);
    const done = confirmSelect(confirmSelect(picked, save, 0), save, 1);
    const drawn = new Set<string>();
    for (let draw = 0; draw < ROSTER_IDS.length * 3; draw++)
      drawn.add(resolveFighters(done, draw)[1]);
    expect([...drawn].some((id) => id.startsWith('custom-'))).toBe(false);
    expect(drawn.size).toBe(ROSTER_IDS.length);
  });

  it('can start the random pick on a custom fighter', () => {
    const open = new Set(
      Array.from({ length: 40 }, (_, draw) =>
        slotFighter(slotLayout(save), randomUnlockedSlot(save, draw)),
      ),
    );
    expect(open.has('custom-aaaa')).toBe(true);
  });
});

describe('rosterColumns', () => {
  it.each([
    [16, 16],
    [17, 9],
    [21, 11],
    [22, 11],
  ])('lays out %i tiles in %i columns', (tiles, columns) => {
    expect(rosterColumns(tiles)).toBe(columns);
  });
});
