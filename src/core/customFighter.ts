/**
 * Custom fighters: a player-made look on top of an existing fighter's moves, combos, passive and
 * stats, so every custom fighter is balanced by construction. This module turns the creator's
 * choices into a visual, builds a full fighter definition, and sanitises anything read back from a
 * save so that only values from the fixed option lists can survive.
 */

import {
  BUILDS,
  type Choice,
  FACIAL_HAIR,
  GLASSES,
  HAIR_COLOURS,
  HAIR_STYLES,
  HEAD_SIZES,
  LAYERS,
  OUTFIT_COLOURS,
  PROPS,
  SKIN_TONES,
  SLEEVES,
} from './data/customOptions';
import { FIGHTERS, getFighterDef } from './data/fighters';
import type { FighterDef, FighterVisual, WornProp } from './types';

/** Most custom fighters a save can hold. */
export const MAX_CUSTOM_FIGHTERS = 6;
/** Longest name, counted in characters (code points). */
export const MAX_NAME_LENGTH = 16;
/** Prefix of every custom fighter id; roster ids never start with it. */
export const CUSTOM_ID_PREFIX = 'custom-';
/** Shape of a well-formed custom fighter id. */
export const CUSTOM_ID_PATTERN = /^custom-[0-9a-z]{4,12}$/;
/** Radix of the id token. */
const ID_RADIX = 36;
/** Longest id token, in characters. */
const ID_TOKEN_LENGTH = 7;
/** Fixed colours and expression every custom fighter shares. */
const SHOE_COLOUR = 0x1c1c22;
const DEFAULT_BROWS = 'raised';
const DEFAULT_MOUTH = 'smirk';
/** Marks removed from a name: control, format, line and paragraph separators. */
const UNWANTED_NAME_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

/** A saved custom fighter: a name, the roster fighter it fights like, and its look. */
export interface CustomFighterSpec {
  id: string;
  name: string;
  /** Roster fighter id supplying moves, combos, passive and stats. */
  style: string;
  visual: FighterVisual;
}

/** What the creator lets a player pick, as the id of one choice per row. */
export interface CustomChoices {
  build: string;
  head: string;
  skin: string;
  hair: string;
  hairColour: string;
  facialHair: string;
  glasses: string;
  sleeves: string;
  layer: string;
  top: string;
  trousers: string;
  prop: string;
}

/** Raised when a save would hold more custom fighters than the cap. */
export class CustomFighterLimitError extends Error {
  constructor() {
    super(`A save holds at most ${MAX_CUSTOM_FIGHTERS} custom fighters`);
    this.name = 'CustomFighterLimitError';
  }
}

/** Raised when the choices name an option that is not on a list. */
export class UnknownCustomOptionError extends Error {
  constructor(row: string, id: string) {
    super(`No option ${id} in ${row}`);
    this.name = 'UnknownCustomOptionError';
  }
}

/** Finds the choice with an id, or raises. */
function pick<Value>(row: string, list: readonly Choice<Value>[], id: string): Choice<Value> {
  const found = list.find((choice) => choice.id === id);
  if (found === undefined) throw new UnknownCustomOptionError(row, id);
  return found;
}

/** The choices a fresh creator starts on. */
export function defaultChoices(): CustomChoices {
  return {
    build: 'average',
    head: 'medium',
    skin: 'honey',
    hair: 'sidePart',
    hairColour: 'darkBrown',
    facialHair: 'none',
    glasses: 'none',
    sleeves: 'long',
    layer: 'none',
    top: 'royal',
    trousers: 'charcoal',
    prop: 'none',
  };
}

/** The worn pieces the glasses, layer and prop choices add up to. */
function wornOf(choices: CustomChoices): WornProp[] {
  const glasses = pick('glasses', GLASSES, choices.glasses).value;
  const layer = pick('layer', LAYERS, choices.layer).value;
  const kit = pick('prop', PROPS, choices.prop).value;
  return [...(glasses === null ? [] : [glasses]), ...(layer === null ? [] : [layer]), ...kit.worn];
}

/** Builds the look the choices stand for. Throws UnknownCustomOptionError for an unknown id. */
export function visualFromChoices(choices: CustomChoices): FighterVisual {
  const build = pick('build', BUILDS, choices.build).value;
  const facial = pick('facialHair', FACIAL_HAIR, choices.facialHair).value;
  const top = pick('top', OUTFIT_COLOURS, choices.top).value;
  const trousers = pick('trousers', OUTFIT_COLOURS, choices.trousers).value;
  const moveProp = pick('prop', PROPS, choices.prop).value.moveProp;
  return {
    ...build,
    headScalePct: pick('head', HEAD_SIZES, choices.head).value,
    palette: {
      skin: pick('skin', SKIN_TONES, choices.skin).value,
      hair: pick('hairColour', HAIR_COLOURS, choices.hairColour).value,
      shirt: top,
      vest: top,
      trousers,
      shoes: SHOE_COLOUR,
      drape: trousers,
      accent: trousers,
    },
    hair: pick('hair', HAIR_STYLES, choices.hair).value,
    beard: facial.beard,
    moustache: facial.moustache,
    brows: DEFAULT_BROWS,
    mouth: DEFAULT_MOUTH,
    sleeves: pick('sleeves', SLEEVES, choices.sleeves).value,
    hem: 'none',
    legCut: 'straight',
    worn: wornOf(choices),
    specialProp: moveProp,
    superProp: moveProp,
  };
}

/** The first choice of a list whose value satisfies a test, as its id, or null. */
function idWhere<Value>(
  list: readonly Choice<Value>[],
  matches: (value: Value) => boolean,
): string | null {
  return list.find((choice) => matches(choice.value))?.id ?? null;
}

/** True for a plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The id of the glasses, layer or prop a worn list holds; the first listed piece wins. */
function wornIdOf(
  list: readonly Choice<WornProp | null>[],
  worn: readonly unknown[],
): string | null {
  return idWhere(list, (piece) => piece !== null && worn.includes(piece)) ?? 'none';
}

/** Reads the choices out of a stored look, or null when a value is not on a list. */
function choicesFromVisual(raw: Record<string, unknown>): CustomChoices | null {
  const palette = raw.palette;
  if (!isRecord(palette) || !Array.isArray(raw.worn)) return null;
  const worn: readonly unknown[] = raw.worn;
  const kit = idWhere(
    PROPS,
    (value) => value.worn.length > 0 && value.worn.every((p) => worn.includes(p)),
  );
  const choices = {
    build: idWhere(BUILDS, (size) =>
      Object.entries(size).every(([key, number]) => raw[key] === number),
    ),
    head: idWhere(HEAD_SIZES, (size) => size === raw.headScalePct),
    skin: idWhere(SKIN_TONES, (colour) => colour === palette.skin),
    hair: idWhere(HAIR_STYLES, (style) => style === raw.hair),
    hairColour: idWhere(HAIR_COLOURS, (colour) => colour === palette.hair),
    facialHair: idWhere(
      FACIAL_HAIR,
      (face) => face.beard === raw.beard && face.moustache === raw.moustache,
    ),
    glasses: wornIdOf(GLASSES, worn),
    sleeves: idWhere(SLEEVES, (style) => style === raw.sleeves),
    layer: wornIdOf(LAYERS, worn),
    top: idWhere(OUTFIT_COLOURS, (colour) => colour === palette.shirt),
    trousers: idWhere(OUTFIT_COLOURS, (colour) => colour === palette.trousers),
    prop: kit ?? 'none',
  };
  return Object.values(choices).every((id) => id !== null) ? (choices as CustomChoices) : null;
}

/** JSON with object keys sorted, so two looks compare equal whatever order they were written in. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    isRecord(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
}

/**
 * Reads a stored look back as choices. The look must equal, key for key, what those choices
 * build, so an unknown option, an extra worn piece or a changed number all make it null.
 */
export function choicesOfVisual(raw: unknown): CustomChoices | null {
  if (!isRecord(raw)) return null;
  const choices = choicesFromVisual(raw);
  if (choices === null) return null;
  return canonicalJson(visualFromChoices(choices)) === canonicalJson(raw) ? choices : null;
}

/** Strips unwanted characters and trims. Returns null when nothing or too much is left. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(UNWANTED_NAME_CHARACTERS, '').trim();
  const length = Array.from(cleaned).length;
  return length >= 1 && length <= MAX_NAME_LENGTH ? cleaned : null;
}

/** Checks a stored fighter and returns a clean copy, or null when anything about it is wrong. */
export function sanitizeCustomSpec(raw: unknown): CustomFighterSpec | null {
  if (!isRecord(raw)) return null;
  const { id, style } = raw;
  const name = cleanName(raw.name);
  if (typeof id !== 'string' || !CUSTOM_ID_PATTERN.test(id) || name === null) return null;
  if (typeof style !== 'string' || !Object.hasOwn(FIGHTERS, style)) return null;
  const choices = choicesOfVisual(raw.visual);
  if (choices === null) return null;
  return { id, name, style, visual: visualFromChoices(choices) };
}

/** Sanitises a stored list: bad entries and repeated ids drop out, and the cap applies. */
export function sanitizeCustomList(raw: unknown): CustomFighterSpec[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const specs: CustomFighterSpec[] = [];
  for (const entry of raw) {
    const spec = sanitizeCustomSpec(entry);
    if (spec === null || seen.has(spec.id)) continue;
    seen.add(spec.id);
    specs.push(spec);
  }
  return specs.slice(0, MAX_CUSTOM_FIGHTERS);
}

/** Builds the full fighter definition of a custom fighter from its style fighter. */
export function buildCustomDef(spec: CustomFighterSpec): FighterDef {
  const style = getFighterDef(spec.style);
  return {
    ...style,
    id: spec.id,
    name: spec.name,
    tileLabel: spec.name,
    styleId: spec.style,
    visual: spec.visual,
  };
}

/** Makes an id from a random draw that no existing id uses. */
export function newCustomId(existing: readonly string[], draw: number): string {
  let token = Math.trunc(Math.abs(draw));
  let id = toId(token);
  while (existing.includes(id)) {
    token += 1;
    id = toId(token);
  }
  return id;
}

/** Formats a number as a fixed-length custom fighter id. */
function toId(token: number): string {
  return `${CUSTOM_ID_PREFIX}${token.toString(ID_RADIX).padStart(ID_TOKEN_LENGTH, '0')}`;
}

/** Adds a fighter, or replaces the one with its id. Raises when a new one would pass the cap. */
export function saveCustomSpec(
  list: readonly CustomFighterSpec[],
  spec: CustomFighterSpec,
): CustomFighterSpec[] {
  const exists = list.some((entry) => entry.id === spec.id);
  if (exists) return list.map((entry) => (entry.id === spec.id ? spec : entry));
  if (list.length >= MAX_CUSTOM_FIGHTERS) throw new CustomFighterLimitError();
  return [...list, spec];
}

/** Removes the fighter with an id; a list without it comes back unchanged. */
export function removeCustomSpec(
  list: readonly CustomFighterSpec[],
  id: string,
): CustomFighterSpec[] {
  return list.filter((entry) => entry.id !== id);
}

/** The definition of a roster or saved custom fighter, or null for an id that is neither. */
export function resolveFighterDef(
  customs: readonly CustomFighterSpec[],
  id: string,
): FighterDef | null {
  if (Object.hasOwn(FIGHTERS, id)) return getFighterDef(id);
  const spec = customs.find((entry) => entry.id === id);
  return spec === undefined ? null : buildCustomDef(spec);
}
