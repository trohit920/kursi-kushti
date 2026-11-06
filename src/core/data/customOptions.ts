/**
 * The fixed lists a custom fighter is built from: builds, head sizes, skin tones, hair, facial hair,
 * glasses, cape, colours and props. A custom fighter can only ever hold values from these lists,
 * so nothing in it can be a flag, a logo, a text or a symbol, and no outfit can wear the saffron,
 * white and green trio (there are no oranges or whites here, and an outfit has two colours).
 */

import type { HairStyle, SleeveStyle, WornProp } from '../types';

/** One named choice of a row. */
export interface Choice<Value> {
  id: string;
  label: string;
  value: Value;
}

/** Body proportions in world units, as the five numbers of a visual. */
export interface BuildSize {
  torsoWidth: number;
  torsoHeight: number;
  armLength: number;
  legLength: number;
  limbRadius: number;
}

/** What a facial hair choice puts on the face; any beard comes with a moustache. */
export interface FacialHair {
  beard: 'none' | 'short' | 'full';
  moustache: 'none' | 'trim' | 'curved' | 'handlebar';
}

/** What a prop choice carries: worn pieces and the props of the special and the super. */
export interface PropKit {
  worn: readonly WornProp[];
  moveProp: 'megaphone' | 'gavel' | 'giantScissors' | null;
}

/** Body builds, from slim to broad and tall. */
export const BUILDS: readonly Choice<BuildSize>[] = [
  {
    id: 'slim',
    label: 'Slim',
    value: { torsoWidth: 50, torsoHeight: 64, armLength: 58, legLength: 62, limbRadius: 8 },
  },
  {
    id: 'average',
    label: 'Average',
    value: { torsoWidth: 60, torsoHeight: 62, armLength: 56, legLength: 56, limbRadius: 10 },
  },
  {
    id: 'sturdy',
    label: 'Sturdy',
    value: { torsoWidth: 72, torsoHeight: 62, armLength: 56, legLength: 52, limbRadius: 11 },
  },
  {
    id: 'broad',
    label: 'Broad',
    value: { torsoWidth: 90, torsoHeight: 60, armLength: 52, legLength: 50, limbRadius: 13 },
  },
  {
    id: 'tall',
    label: 'Tall',
    value: { torsoWidth: 62, torsoHeight: 74, armLength: 64, legLength: 82, limbRadius: 9 },
  },
];

/** Head sizes in percent of the base head. */
export const HEAD_SIZES: readonly Choice<number>[] = [
  { id: 'small', label: 'Small', value: 92 },
  { id: 'medium', label: 'Medium', value: 102 },
  { id: 'large', label: 'Large', value: 114 },
];

/** Eight natural skin tones, light to deep. */
export const SKIN_TONES: readonly Choice<number>[] = [
  { id: 'porcelain', label: 'Porcelain', value: 0xf6d9c2 },
  { id: 'fair', label: 'Fair', value: 0xe9bf9a },
  { id: 'sand', label: 'Sand', value: 0xd4a177 },
  { id: 'honey', label: 'Honey', value: 0xbb8658 },
  { id: 'tan', label: 'Tan', value: 0xa06a42 },
  { id: 'brown', label: 'Brown', value: 0x7f4f2e },
  { id: 'umber', label: 'Umber', value: 0x5c3820 },
  { id: 'deep', label: 'Deep', value: 0x3e2515 },
];

/** Hair styles on offer: every real style; the two that sit under headwear are not on the list. */
export const HAIR_STYLES: readonly Choice<HairStyle>[] = [
  { id: 'quiff', label: 'Quiff', value: 'quiff' },
  { id: 'sidePart', label: 'Side part', value: 'sidePart' },
  { id: 'crew', label: 'Crew cut', value: 'crew' },
  { id: 'shaved', label: 'Shaved', value: 'shaved' },
  { id: 'floppy', label: 'Floppy', value: 'floppy' },
  { id: 'receding', label: 'Receding', value: 'receding' },
  { id: 'combed', label: 'Combed', value: 'combed' },
  { id: 'swept', label: 'Swept', value: 'swept' },
  { id: 'spiky', label: 'Spiky', value: 'spiky' },
  { id: 'mane', label: 'Mane', value: 'mane' },
  { id: 'bob', label: 'Bob', value: 'bob' },
  { id: 'tousled', label: 'Tousled', value: 'tousled' },
  { id: 'cotton', label: 'Wispy', value: 'cotton' },
];

/** Eight hair colours, dark to white. */
export const HAIR_COLOURS: readonly Choice<number>[] = [
  { id: 'black', label: 'Black', value: 0x1c1a1e },
  { id: 'darkBrown', label: 'Dark brown', value: 0x3a2418 },
  { id: 'brown', label: 'Brown', value: 0x5e3b24 },
  { id: 'auburn', label: 'Auburn', value: 0x7c3a24 },
  { id: 'blond', label: 'Blond', value: 0xc9a65c },
  { id: 'ginger', label: 'Ginger', value: 0xa9481f },
  { id: 'grey', label: 'Grey', value: 0x9b9ba2 },
  { id: 'silver', label: 'Silver', value: 0xe4e4e8 },
];

/** Facial hair; every beard comes with a moustache, never a bare-lip beard. */
export const FACIAL_HAIR: readonly Choice<FacialHair>[] = [
  { id: 'none', label: 'None', value: { beard: 'none', moustache: 'none' } },
  { id: 'trim', label: 'Trim moustache', value: { beard: 'none', moustache: 'trim' } },
  { id: 'curved', label: 'Curved moustache', value: { beard: 'none', moustache: 'curved' } },
  { id: 'handlebar', label: 'Handlebar', value: { beard: 'none', moustache: 'handlebar' } },
  { id: 'short', label: 'Short beard', value: { beard: 'short', moustache: 'trim' } },
  { id: 'full', label: 'Full beard', value: { beard: 'full', moustache: 'curved' } },
];

/** Glasses: the frames or shades worn, or none. */
export const GLASSES: readonly Choice<WornProp | null>[] = [
  { id: 'none', label: 'None', value: null },
  { id: 'heavy', label: 'Heavy', value: 'spectacles' },
  { id: 'thin', label: 'Thin', value: 'thinGlasses' },
  { id: 'shades', label: 'Shades', value: 'sunglasses' },
];

/** Sleeves. */
export const SLEEVES: readonly Choice<SleeveStyle>[] = [
  { id: 'long', label: 'Long', value: 'fitted' },
  { id: 'short', label: 'Short', value: 'half' },
  { id: 'bare', label: 'Bare', value: 'none' },
];

/** A cape in the trousers colour, or none. */
export const LAYERS: readonly Choice<WornProp | null>[] = [
  { id: 'none', label: 'Off', value: null },
  { id: 'cape', label: 'On', value: 'cape' },
];

/** Twelve outfit colours: no orange and no white, so no outfit can read as a flag. */
export const OUTFIT_COLOURS: readonly Choice<number>[] = [
  { id: 'black', label: 'Black', value: 0x1a1a20 },
  { id: 'charcoal', label: 'Charcoal', value: 0x3a3e4c },
  { id: 'grey', label: 'Grey', value: 0xc4c8d2 },
  { id: 'navy', label: 'Navy', value: 0x22366e },
  { id: 'royal', label: 'Royal blue', value: 0x2f5fd0 },
  { id: 'sky', label: 'Sky blue', value: 0x5aa9e6 },
  { id: 'teal', label: 'Teal', value: 0x1f8a8c },
  { id: 'forest', label: 'Forest', value: 0x2f6e46 },
  { id: 'gold', label: 'Gold', value: 0xe4d23c },
  { id: 'crimson', label: 'Crimson', value: 0xc4283c },
  { id: 'magenta', label: 'Magenta', value: 0xd2358c },
  { id: 'purple', label: 'Purple', value: 0x6a3fb5 },
];

/** Props: a generic everyday item at the belt or in the hand, and the special and super it brings out. */
export const PROPS: readonly Choice<PropKit>[] = [
  { id: 'none', label: 'None', value: { worn: [], moveProp: null } },
  {
    id: 'megaphone',
    label: 'Megaphone',
    value: { worn: ['beltMegaphone'], moveProp: 'megaphone' },
  },
  { id: 'gavel', label: 'Gavel', value: { worn: ['beltGavel'], moveProp: 'gavel' } },
  {
    id: 'scissors',
    label: 'Scissors',
    value: { worn: ['beltScissors'], moveProp: 'giantScissors' },
  },
  { id: 'bottle', label: 'Water bottle', value: { worn: ['beltBottle'], moveProp: null } },
  { id: 'files', label: 'File stack', value: { worn: ['fileStack'], moveProp: null } },
  { id: 'laptop', label: 'Laptop', value: { worn: ['laptop'], moveProp: null } },
];
