import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import { DIFFICULTIES } from '../../src/core/ai/difficulty';
import { INTRO_TICKS, MAX_ROUNDS, ROUND_END_TICKS, ROUND_TICKS } from '../../src/core/constants';
import {
  buildCustomDef,
  CUSTOM_ID_PATTERN,
  type CustomChoices,
  CustomFighterLimitError,
  type CustomFighterSpec,
  choicesOfVisual,
  cleanName,
  defaultChoices,
  MAX_CUSTOM_FIGHTERS,
  MAX_NAME_LENGTH,
  newCustomId,
  removeCustomSpec,
  resolveFighterDef,
  sanitizeCustomList,
  sanitizeCustomSpec,
  saveCustomSpec,
  UnknownCustomOptionError,
  visualFromChoices,
} from '../../src/core/customFighter';
import {
  BUILDS,
  FACIAL_HAIR,
  HAIR_STYLES,
  OUTFIT_COLOURS,
  PROPS,
  SKIN_TONES,
} from '../../src/core/data/customOptions';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { createMatch, stepMatch } from '../../src/core/match';
import type { FighterDef, MatchState } from '../../src/core/types';
import { NO_INPUT } from '../../src/core/types';

const SEED = 42;
const TICK_BUDGET = MAX_ROUNDS * (INTRO_TICKS + ROUND_TICKS + ROUND_END_TICKS);
const ROSTER_IDS = Object.keys(FIGHTERS);
const SAFFRON_HUE_MIN = 10;
const SAFFRON_HUE_MAX = 50;
const SAFFRON_SATURATION_FLOOR = 0.55;
const SAFFRON_VALUE_FLOOR = 0.65;
const WHITE_FLOOR = 0xe0;
const CHANNEL_MASK = 0xff;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;
const SKIN_COUNT_MIN = 6;
const SKIN_COUNT_MAX = 8;

/** A spec with the default look, a style and the given name. */
function specOf(overrides: Partial<CustomFighterSpec> = {}): CustomFighterSpec {
  return {
    id: 'custom-0abc',
    name: 'Zed',
    style: 'mody',
    visual: visualFromChoices(defaultChoices()),
    ...overrides,
  };
}

/** The same spec after a JSON round trip, as a save would hand it back. */
function stored(spec: CustomFighterSpec): unknown {
  return JSON.parse(JSON.stringify(spec));
}

/** A stored spec with one visual field replaced. */
function withVisual(patch: Record<string, unknown>): unknown {
  const raw = stored(specOf()) as { visual: Record<string, unknown> };
  return { ...raw, visual: { ...raw.visual, ...patch } };
}

describe('buildCustomDef', () => {
  it.each(ROSTER_IDS)('keeps every move, combo, passive and stat of the %s style', (style) => {
    const def = buildCustomDef(specOf({ style }));
    const base = getFighterDef(style);
    expect(def.combos).toEqual(base.combos);
    expect(def.specialMoveId).toBe(base.specialMoveId);
    expect(def.superMoveId).toBe(base.superMoveId);
    expect(def.passive).toBe(base.passive);
    expect(def.maxHealth).toBe(base.maxHealth);
    expect(def.walkSpeed).toBe(base.walkSpeed);
    expect(def.specialRecharge).toBe(base.specialRecharge);
    expect(def.perfectWindowTicks).toBe(base.perfectWindowTicks);
    expect(def.perfectSuperBonus).toBe(base.perfectSuperBonus);
    expect(def.styleId).toBe(style);
  });

  it('takes the id, name and look from the spec and is plain JSON', () => {
    const spec = specOf({ name: 'Zed Prime' });
    const def = buildCustomDef(spec);
    expect(def.id).toBe(spec.id);
    expect(def.name).toBe('Zed Prime');
    expect(def.tileLabel).toBe('Zed Prime');
    expect(def.visual).toEqual(spec.visual);
    expect(JSON.parse(JSON.stringify(def))).toEqual(def);
  });
});

describe('sanitizeCustomSpec', () => {
  it('accepts a good spec after a JSON round trip, unchanged', () => {
    const spec = specOf({ style: 'cyber' });
    expect(sanitizeCustomSpec(stored(spec))).toEqual(spec);
  });

  it.each([
    ['null', null],
    ['a number', 7],
    ['an array', []],
    ['a string', 'custom-0abc'],
    ['a roster id', { ...specOf(), id: 'mody' }],
    ['an id with markup', { ...specOf(), id: 'custom-<b>' }],
    ['an upper case id', { ...specOf(), id: 'custom-ABCD' }],
    ['a too short id', { ...specOf(), id: 'custom-ab' }],
    ['an id that is not text', { ...specOf(), id: 12 }],
    ['an empty name', { ...specOf(), name: '' }],
    ['a blank name', { ...specOf(), name: '   ' }],
    ['a name of control characters', { ...specOf(), name: '\u0000\u0007' }],
    ['a 17 character name', { ...specOf(), name: 'a'.repeat(MAX_NAME_LENGTH + 1) }],
    ['a name that is not text', { ...specOf(), name: 5 }],
    ['an unknown style', { ...specOf(), style: 'ghost' }],
    ['a style that is not text', { ...specOf(), style: ['mody'] }],
    ['a style from the prototype chain', { ...specOf(), style: 'constructor' }],
    ['no look', { id: 'custom-0abc', name: 'Zed', style: 'mody' }],
    ['a look that is not an object', { ...specOf(), visual: 'tall' }],
  ])('rejects %s', (_label, raw) => {
    expect(sanitizeCustomSpec(raw)).toBeNull();
  });

  it.each([
    ['hair that sits under headwear', { hair: 'underCap' }],
    ['hooded hair', { hair: 'hooded' }],
    ['an unknown hair style', { hair: 'mohawk' }],
    ['a head size that is not on the list', { headScalePct: 300 }],
    ['a head size that is text', { headScalePct: '102' }],
    ['a body size that is not on the list', { torsoWidth: 500 }],
    ['an unknown beard', { beard: 'goatee' }],
    ['a beard without a moustache', { beard: 'full', moustache: 'none' }],
    ['a worn piece from the roster', { worn: ['bugHood'] }],
    ['two pieces of eyewear', { worn: ['spectacles', 'sunglasses'] }],
    ['a worn list that is not a list', { worn: 'cape' }],
    ['a prop that does not match the worn piece', { specialProp: 'megaphone' }],
    ['a changed hem', { hem: 'kurta' }],
    ['changed sleeves', { sleeves: 'baggy' }],
  ])('rejects %s', (_label, patch) => {
    expect(sanitizeCustomSpec(withVisual(patch))).toBeNull();
  });

  it.each([
    ['skin', { skin: 0x123456 }],
    ['hair', { hair: 0xffffff }],
    ['shirt', { shirt: 0xff9933 }],
    ['trousers', { trousers: 0xffffff }],
    ['shoes', { shoes: 0x00ff00 }],
  ])('rejects a %s colour that is not on the list', (_label, patch) => {
    const raw = stored(specOf()) as { visual: { palette: Record<string, unknown> } };
    const palette = { ...raw.visual.palette, ...patch };
    expect(sanitizeCustomSpec({ ...raw, visual: { ...raw.visual, palette } })).toBeNull();
  });

  it('keeps a name as text with control characters stripped and ends trimmed', () => {
    expect(sanitizeCustomSpec({ ...specOf(), name: '  Zed\u0000 ‮X\n ' })?.name).toBe('Zed X');
  });

  it('keeps markup in a name as plain characters', () => {
    const name = '<b>x</b>';
    expect(sanitizeCustomSpec({ ...specOf(), name })?.name).toBe(name);
  });

  it('drops keys it does not know', () => {
    const spec = sanitizeCustomSpec({ ...specOf(), extra: 'x', visual: { ...specOf().visual } });
    expect(Object.keys(spec ?? {}).sort()).toEqual(['id', 'name', 'style', 'visual']);
  });
});

describe('sanitizeCustomList', () => {
  it('drops a spec whose style no longer exists and keeps the rest', () => {
    const list = sanitizeCustomList([
      specOf({ id: 'custom-aaaa' }),
      { ...specOf({ id: 'custom-bbbb' }), style: 'retired' },
      specOf({ id: 'custom-cccc' }),
    ]);
    expect(list.map((spec) => spec.id)).toEqual(['custom-aaaa', 'custom-cccc']);
  });

  it('drops repeated ids and caps the list', () => {
    const many = Array.from({ length: MAX_CUSTOM_FIGHTERS + 3 }, (_, i) =>
      specOf({ id: `custom-${String(i).padStart(4, '0')}` }),
    );
    expect(sanitizeCustomList(many)).toHaveLength(MAX_CUSTOM_FIGHTERS);
    expect(sanitizeCustomList([specOf(), specOf()])).toHaveLength(1);
  });

  it.each([null, undefined, 'x', 3, {}])('gives an empty list for %s', (raw) => {
    expect(sanitizeCustomList(raw)).toEqual([]);
  });
});

describe('cleanName', () => {
  it.each([
    ['Zed', 'Zed'],
    ['  Zed  ', 'Zed'],
    ['a\tb', 'ab'],
    ['x'.repeat(MAX_NAME_LENGTH), 'x'.repeat(MAX_NAME_LENGTH)],
    ['\u{1f600}'.repeat(MAX_NAME_LENGTH), '\u{1f600}'.repeat(MAX_NAME_LENGTH)],
  ])('cleans %j to %j', (raw, cleaned) => {
    expect(cleanName(raw)).toBe(cleaned);
  });

  it.each([[''], ['  '], ['\u0001'], ['x'.repeat(MAX_NAME_LENGTH + 1)], [42], [null]])(
    'refuses %j',
    (raw) => {
      expect(cleanName(raw)).toBeNull();
    },
  );
});

describe('save list helpers', () => {
  it('adds, replaces and removes by id, never mutating the list', () => {
    const first = specOf({ id: 'custom-aaaa' });
    const list = Object.freeze([first]);
    const renamed = { ...first, name: 'New' };
    expect(saveCustomSpec(list, renamed)).toEqual([renamed]);
    expect(saveCustomSpec(list, specOf({ id: 'custom-bbbb' }))).toHaveLength(2);
    expect(removeCustomSpec(list, 'custom-aaaa')).toEqual([]);
    expect(removeCustomSpec(list, 'custom-zzzz')).toEqual(list);
    expect(list).toEqual([first]);
  });

  it('refuses a new fighter past the cap but still lets a full list edit one', () => {
    const full = Array.from({ length: MAX_CUSTOM_FIGHTERS }, (_, i) =>
      specOf({ id: `custom-000${i}` }),
    );
    expect(() => saveCustomSpec(full, specOf({ id: 'custom-9999' }))).toThrow(
      CustomFighterLimitError,
    );
    const edited = { ...(full[0] as CustomFighterSpec), name: 'Edited' };
    expect(saveCustomSpec(full, edited)[0]?.name).toBe('Edited');
  });

  it('makes well-formed ids that skip ones already used', () => {
    const first = newCustomId([], 12345);
    expect(first).toMatch(CUSTOM_ID_PATTERN);
    const second = newCustomId([first], 12345);
    expect(second).toMatch(CUSTOM_ID_PATTERN);
    expect(second).not.toBe(first);
    expect(newCustomId([], 4294967295)).toMatch(CUSTOM_ID_PATTERN);
  });

  it('resolves roster ids, saved custom ids and nothing else', () => {
    const spec = specOf({ id: 'custom-aaaa', name: 'Zed' });
    expect(resolveFighterDef([spec], 'cyber')?.id).toBe('cyber');
    expect(resolveFighterDef([spec], 'custom-aaaa')?.name).toBe('Zed');
    expect(resolveFighterDef([spec], 'custom-bbbb')).toBeNull();
    expect(resolveFighterDef([], 'constructor')).toBeNull();
  });
});

describe('creator choices', () => {
  it('reads every choice back from the look it built', () => {
    const choices: CustomChoices = {
      ...defaultChoices(),
      build: 'broad',
      hair: 'mane',
      facialHair: 'handlebar',
      glasses: 'shades',
      layer: 'cape',
      prop: 'scissors',
    };
    expect(choicesOfVisual(visualFromChoices(choices))).toEqual(choices);
  });

  it('refuses an unknown option id', () => {
    expect(() => visualFromChoices({ ...defaultChoices(), hair: 'hooded' })).toThrow(
      UnknownCustomOptionError,
    );
  });

  it.each(BUILDS)('builds, reads back and plays the $id build', ({ id }) => {
    const choices = { ...defaultChoices(), build: id };
    expect(choicesOfVisual(visualFromChoices(choices))).toEqual(choices);
  });

  it.each(HAIR_STYLES)('offers the $label hair style and reads it back', ({ id }) => {
    const choices = { ...defaultChoices(), hair: id };
    expect(choicesOfVisual(visualFromChoices(choices))).toEqual(choices);
  });

  it.each(PROPS)('reads the $label prop back', ({ id }) => {
    const choices = { ...defaultChoices(), prop: id, glasses: 'thin', layer: 'cape' };
    expect(choicesOfVisual(visualFromChoices(choices))).toEqual(choices);
  });
});

describe('option lists', () => {
  it('leaves hair that only sits under headwear off the list', () => {
    const styles = HAIR_STYLES.map((choice) => choice.value);
    expect(styles).not.toContain('underCap');
    expect(styles).not.toContain('hooded');
    expect(styles).toHaveLength(13);
  });

  it('gives every beard a moustache', () => {
    for (const { value } of FACIAL_HAIR) {
      if (value.beard !== 'none') expect(value.moustache).not.toBe('none');
    }
  });

  it('offers six to eight skin tones, wider than the roster range', () => {
    expect(SKIN_TONES.length).toBeGreaterThanOrEqual(SKIN_COUNT_MIN);
    expect(SKIN_TONES.length).toBeLessThanOrEqual(SKIN_COUNT_MAX);
    const brightness = SKIN_TONES.map(({ value }) => channelSum(value));
    const roster = Object.values(FIGHTERS).map((def) => channelSum(def.visual.palette.skin));
    expect(Math.max(...brightness) - Math.min(...brightness)).toBeGreaterThan(
      Math.max(...roster) - Math.min(...roster),
    );
  });

  it('has no orange and no near white among the outfit colours', () => {
    for (const { value } of OUTFIT_COLOURS) {
      expect(isSaffron(value)).toBe(false);
      expect(Math.min(...channels(value))).toBeLessThan(WHITE_FLOOR);
    }
  });

  it('never builds an outfit with more than two cloth colours besides the dark shoes', () => {
    const { palette } = visualFromChoices({ ...defaultChoices(), layer: 'cape' });
    const cloth = new Set([
      palette.shirt,
      palette.vest,
      palette.trousers,
      palette.drape,
      palette.accent,
    ]);
    expect(cloth.size).toBeLessThanOrEqual(2);
  });

  it('keeps the props to generic items with no flag, text or logo', () => {
    const moveProps = PROPS.map((choice) => choice.value.moveProp);
    for (const forbidden of ['roadSign', 'whiteboard', 'photoBook', 'longScarf', 'bigCamera']) {
      expect(moveProps).not.toContain(forbidden);
    }
  });
});

describe('a custom fighter in a match', () => {
  /** Plays AI against AI to the end and returns the final state. */
  function playOut(defs: [FighterDef, FighterDef], seed: number): MatchState {
    let state = createMatch({ fighterIds: [defs[0].id, defs[1].id], seed, defs });
    let first = createAiMemory(seed + 1);
    let second = createAiMemory(seed + 2);
    for (let tick = 0; tick < TICK_BUDGET && state.phase !== 'matchEnd'; tick++) {
      const a = decideAi(state, 0, DIFFICULTIES.pm, first);
      const b = decideAi(state, 1, DIFFICULTIES.pm, second);
      first = a.memory;
      second = b.memory;
      state = stepMatch(state, [a.input, b.input]);
    }
    return state;
  }

  const custom = buildCustomDef(specOf({ style: 'cyber', name: 'Zed' }));
  const rival = getFighterDef('gavel');

  it('plays a full AI match to the end, the same way every time', () => {
    const one = playOut([custom, rival], SEED);
    const two = playOut([custom, rival], SEED);
    expect(one.phase).toBe('matchEnd');
    expect(JSON.stringify(two)).toBe(JSON.stringify(one));
  });

  it('carries its definitions in plain JSON state', () => {
    const state = createMatch({
      fighterIds: [custom.id, rival.id],
      seed: SEED,
      defs: [custom, rival],
    });
    expect(state.defs[0].name).toBe('Zed');
    expect(state.fighters[0].id).toBe(custom.id);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it('fights exactly like its style fighter', () => {
    const asStyle = playOut([getFighterDef('cyber'), rival], SEED);
    const asCustom = playOut([custom, rival], SEED);
    const project = (state: MatchState): unknown => ({
      tick: state.tick,
      roundWins: state.roundWins,
      winner: state.winner,
      fighters: state.fighters.map(({ x, health, super: meter }) => ({ x, health, meter })),
    });
    expect(project(asCustom)).toEqual(project(asStyle));
  });

  it('takes the passive of its style, and the Firewall Patch shield with it', () => {
    const state = createMatch({
      fighterIds: [custom.id, rival.id],
      seed: SEED,
      defs: [custom, rival],
    });
    expect(state.fighters[0].passive.shieldHp).toBeGreaterThan(0);
    expect(state.fighters[1].passive.shieldHp).toBe(0);
  });

  it('never mutates the definitions while stepping', () => {
    const before = JSON.stringify(custom);
    let state = createMatch({
      fighterIds: [custom.id, rival.id],
      seed: SEED,
      defs: [custom, rival],
    });
    for (let tick = 0; tick < INTRO_TICKS + 60; tick++)
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
    expect(JSON.stringify(custom)).toBe(before);
  });
});

/** The three 8-bit channels of a 0xRRGGBB colour. */
function channels(colour: number): [number, number, number] {
  return [
    (colour >> RED_SHIFT) & CHANNEL_MASK,
    (colour >> GREEN_SHIFT) & CHANNEL_MASK,
    colour & CHANNEL_MASK,
  ];
}

/** Sum of the channels, a rough brightness. */
function channelSum(colour: number): number {
  return channels(colour).reduce((total, channel) => total + channel, 0);
}

/** True for any vivid orange, as the roster tests define saffron-family. */
function isSaffron(colour: number): boolean {
  const [red, green, blue] = channels(colour);
  const top = Math.max(red, green, blue);
  const span = top - Math.min(red, green, blue);
  let hue = 0;
  if (span > 0 && top === red) hue = (((green - blue) / span + 6) % 6) * 60;
  else if (span > 0 && top === green) hue = ((blue - red) / span + 2) * 60;
  else if (span > 0) hue = ((red - green) / span + 4) * 60;
  const saturation = top === 0 ? 0 : span / top;
  return (
    hue >= SAFFRON_HUE_MIN &&
    hue <= SAFFRON_HUE_MAX &&
    saturation >= SAFFRON_SATURATION_FLOOR &&
    top / CHANNEL_MASK >= SAFFRON_VALUE_FLOOR
  );
}
