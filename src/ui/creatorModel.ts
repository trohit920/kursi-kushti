/**
 * Pure logic of the fighter creator: the rows and their options, the draft being edited, stepping an
 * option or the active row, turning a draft into a saved spec, and mapping keys to actions. It
 * touches no DOM, so every rule here is covered by tests.
 */

import {
  buildCustomDef,
  type CustomChoices,
  type CustomFighterSpec,
  choicesOfVisual,
  cleanName,
  defaultChoices,
  MAX_NAME_LENGTH,
  visualFromChoices,
} from '../core/customFighter';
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
} from '../core/data/customOptions';
import { FIGHTERS } from '../core/data/fighters';
import type { FighterDef } from '../core/types';

/** Longest name the field accepts. */
export const NAME_MAX_LENGTH = MAX_NAME_LENGTH;
/** Shown when the name is empty after cleaning. */
export const NAME_MISSING = 'Name your fighter.';
/** The style a new fighter starts on. */
export const DEFAULT_STYLE = 'mody';

const HEX_RADIX = 16;
const HEX_DIGITS = 6;

/** The rows of the creator, top to bottom. */
export type RowKey = keyof CustomChoices | 'name' | 'style';

/** How a row draws its options. */
export type RowKind = 'text' | 'chips' | 'swatches' | 'stepper';

/** One option of a row. */
export interface RowOption {
  id: string;
  label: string;
  /** CSS colour of a swatch. */
  swatch?: string;
  /** A second, smaller line, such as a style's passive. */
  detail?: string;
}

/** One row of the creator. */
export interface RowDef {
  key: RowKey;
  label: string;
  kind: RowKind;
  options: readonly RowOption[];
}

/** What the player is editing. */
export interface Draft {
  name: string;
  /** Roster fighter id the new fighter fights like. */
  style: string;
  choices: CustomChoices;
}

/** What a key press asks for. */
export type CreatorKeyAction =
  | { kind: 'step'; delta: number }
  | { kind: 'row'; delta: number }
  | { kind: 'save' }
  | { kind: 'back' };

/** Formats a 0xRRGGBB colour for CSS. */
function cssColour(colour: number): string {
  return `#${colour.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')}`;
}

/** Options of a list of plain choices. */
function plain<Value>(list: readonly Choice<Value>[]): RowOption[] {
  return list.map(({ id, label }) => ({ id, label }));
}

/** Options of a list of colour choices, drawn as swatches. */
function swatches(list: readonly Choice<number>[]): RowOption[] {
  return list.map(({ id, label, value }) => ({ id, label, swatch: cssColour(value) }));
}

/** Options of the fighting style row: each roster fighter's archetype and passive. */
function styleOptions(): RowOption[] {
  return Object.values(FIGHTERS).map((def) => ({
    id: def.id,
    label: def.archetype,
    detail: def.passiveName,
  }));
}

/** Every row of the creator, in the order the keyboard walks them. */
export const CREATOR_ROWS: readonly RowDef[] = [
  { key: 'name', label: 'Name', kind: 'text', options: [] },
  { key: 'build', label: 'Build', kind: 'chips', options: plain(BUILDS) },
  { key: 'head', label: 'Head', kind: 'chips', options: plain(HEAD_SIZES) },
  { key: 'skin', label: 'Skin', kind: 'swatches', options: swatches(SKIN_TONES) },
  { key: 'hair', label: 'Hair', kind: 'stepper', options: plain(HAIR_STYLES) },
  { key: 'hairColour', label: 'Hair colour', kind: 'swatches', options: swatches(HAIR_COLOURS) },
  { key: 'facialHair', label: 'Facial hair', kind: 'stepper', options: plain(FACIAL_HAIR) },
  { key: 'glasses', label: 'Glasses', kind: 'chips', options: plain(GLASSES) },
  { key: 'sleeves', label: 'Sleeves', kind: 'chips', options: plain(SLEEVES) },
  { key: 'layer', label: 'Cape', kind: 'chips', options: plain(LAYERS) },
  { key: 'top', label: 'Top', kind: 'swatches', options: swatches(OUTFIT_COLOURS) },
  { key: 'trousers', label: 'Trousers', kind: 'swatches', options: swatches(OUTFIT_COLOURS) },
  { key: 'prop', label: 'Prop', kind: 'stepper', options: plain(PROPS) },
  { key: 'style', label: 'Style', kind: 'stepper', options: styleOptions() },
];

/** The draft a new fighter starts from, or the one an existing fighter is edited from. */
export function draftFrom(spec: CustomFighterSpec | null): Draft {
  if (spec === null) return { name: '', style: DEFAULT_STYLE, choices: defaultChoices() };
  return {
    name: spec.name,
    style: spec.style,
    choices: choicesOfVisual(spec.visual) ?? defaultChoices(),
  };
}

/** True when the draft differs from where it started, so leaving would throw work away. */
export function draftChanged(before: Draft, after: Draft): boolean {
  if (before.name !== after.name || before.style !== after.style) return true;
  const keys = Object.keys(after.choices) as Array<keyof Draft['choices']>;
  return keys.some((key) => before.choices[key] !== after.choices[key]);
}

/** The id of the option a row currently holds. */
export function optionOf(draft: Draft, key: Exclude<RowKey, 'name'>): string {
  return key === 'style' ? draft.style : draft.choices[key];
}

/** Sets a row to an option; an id that is not on the row's list leaves the draft unchanged. */
export function setOption(draft: Draft, key: Exclude<RowKey, 'name'>, id: string): Draft {
  const row = CREATOR_ROWS.find((candidate) => candidate.key === key);
  if (row === undefined || !row.options.some((option) => option.id === id)) return draft;
  if (key === 'style') return { ...draft, style: id };
  return { ...draft, choices: { ...draft.choices, [key]: id } };
}

/** Steps a row to its next or previous option, wrapping at the ends. */
export function stepOption(draft: Draft, key: Exclude<RowKey, 'name'>, delta: number): Draft {
  const row = CREATOR_ROWS.find((candidate) => candidate.key === key);
  if (row === undefined || row.options.length === 0) return draft;
  const count = row.options.length;
  const index = row.options.findIndex((option) => option.id === optionOf(draft, key));
  const next = row.options[(((index + delta) % count) + count) % count];
  return next === undefined ? draft : setOption(draft, key, next.id);
}

/** Moves the active row by delta, wrapping. */
export function moveRow(row: number, delta: number): number {
  const count = CREATOR_ROWS.length;
  return (((row + delta) % count) + count) % count;
}

/** Id of the unsaved fighter shown in the preview. */
export const PREVIEW_ID = 'custom-preview';

/** The fighter the draft would be, for the live preview; it has no saved id. */
export function previewDef(draft: Draft): FighterDef {
  return buildCustomDef({
    id: PREVIEW_ID,
    name: draft.name,
    style: draft.style,
    visual: visualFromChoices(draft.choices),
  });
}

/** Why the draft cannot be saved yet, or null when it can. */
export function draftProblem(draft: Draft): string | null {
  return cleanName(draft.name) === null ? NAME_MISSING : null;
}

/** Turns a draft into the spec to save, or null while the name is missing. */
export function draftToSpec(draft: Draft, id: string): CustomFighterSpec | null {
  const name = cleanName(draft.name);
  if (name === null) return null;
  return { id, name, style: draft.style, visual: visualFromChoices(draft.choices) };
}

const STEP_KEYS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  KeyA: -1,
  KeyD: 1,
};
const ROW_KEYS: Readonly<Record<string, number>> = {
  ArrowUp: -1,
  ArrowDown: 1,
  KeyW: -1,
  KeyS: 1,
};
const SAVE_KEY = 'Enter';
const BACK_KEY = 'Escape';

/**
 * What a key asks for. In the name field the letters and the left and right arrows belong to the
 * text, so only up, down, Enter and Esc are keys of the creator there.
 */
export function creatorKeyAction(code: string, inTextField: boolean): CreatorKeyAction | null {
  if (code === BACK_KEY) return { kind: 'back' };
  if (code === SAVE_KEY || code === 'NumpadEnter') return { kind: 'save' };
  const row = ROW_KEYS[code];
  if (row !== undefined && (!inTextField || code.startsWith('Arrow')))
    return { kind: 'row', delta: row };
  const step = STEP_KEYS[code];
  if (step !== undefined && !inTextField) return { kind: 'step', delta: step };
  return null;
}
