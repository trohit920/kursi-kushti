/**
 * Procedural surface maps as plain bytes: floorboards, woven mats, tiles, wet ground, carpet, studio
 * panels, wood grain, cloth weave, plaster and earth. Each kind paints greyscale tone, height and
 * roughness; heights become a normal map. Everything tiles, uses seeded noise and touches no browser
 * API, so a floor looks the same every time and these functions can be tested directly.
 */

import { hash, mottle, ramp, stretchedNoise, tileNoise } from './proceduralNoise';

const CHANNELS = 4;
const BYTE_MAX = 255;
const NORMAL_MID = 0.5;
const HALF = 0.5;
/** Normal strength is set at this texture size and scaled with the size, so a tier looks the same. */
const REFERENCE_SIZE = 256;
/** Noise fine enough to read as texture, at a cell count that stays the same at every map size. */
const FINE_NOISE_CELLS = 96;

/** A surface's maps, RGBA bytes, row zero at v = 0. */
export interface SurfaceMaps {
  size: number;
  /** A greyscale tone, multiplied into a material's colour. */
  albedo: Uint8Array<ArrayBuffer>;
  normal: Uint8Array<ArrayBuffer>;
  /** Green holds roughness, as Three.js reads it. */
  surface: Uint8Array<ArrayBuffer>;
}

/** Every kind of surface that can be painted. */
export const MAP_KINDS = [
  'boards',
  'woven',
  'lino',
  'wet',
  'carpet',
  'panel',
  'wood',
  'weave',
  'plaster',
  'earth',
] as const;

/** One kind of surface. */
export type MapKind = (typeof MAP_KINDS)[number];

/** Greyscale tone, height and roughness of a tile, each 0 to 1 per texel, before they become bytes. */
interface PaintedFields {
  tone: Float32Array;
  height: Float32Array;
  rough: Float32Array;
  /** How steep the height's slopes are in the normal map. */
  normalStrength: number;
}

/** Turns a tiling height field into a tiling tangent-space normal map. */
export function heightsToNormals(
  heights: Float32Array,
  size: number,
  strength: number,
): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size * size * CHANNELS);
  for (let y = 0; y < size; y++) {
    const up = ((y + 1) % size) * size;
    const down = ((y + size - 1) % size) * size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const right = (x + 1) % size;
      const left = (x + size - 1) % size;
      const nx = -((heights[row + right] ?? 0) - (heights[row + left] ?? 0)) * strength;
      const ny = -((heights[up + x] ?? 0) - (heights[down + x] ?? 0)) * strength;
      const scale = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const start = (row + x) * CHANNELS;
      bytes[start] = Math.round((nx * scale * NORMAL_MID + NORMAL_MID) * BYTE_MAX);
      bytes[start + 1] = Math.round((ny * scale * NORMAL_MID + NORMAL_MID) * BYTE_MAX);
      bytes[start + 2] = Math.round((scale * NORMAL_MID + NORMAL_MID) * BYTE_MAX);
      bytes[start + 3] = BYTE_MAX;
    }
  }
  return bytes;
}

/** Empty fields for a tile. */
function blankFields(size: number, normalStrength: number): PaintedFields {
  const count = size * size;
  return {
    tone: new Float32Array(count),
    height: new Float32Array(count),
    rough: new Float32Array(count),
    normalStrength,
  };
}

/** Floorboards; tones, heights and roughness are shares of 0 to 1. */
const BOARDS = {
  relief: 2.2,
  planksPerTile: 7,
  jointsPerTile: 1,
  seamWidth: 0.012,
  jointWidth: 0.003,
  grainCells: [5, 150],
  blotchCells: 6,
  baseTone: 0.74,
  plankTone: 0.13,
  grainTone: 0.16,
  blotchTone: 0.1,
  grooveDarkening: 0.38,
  grainHeight: 0.2,
  baseRough: 0.46,
  grainRough: 0.22,
  grooveRough: 0.35,
} as const;

/** Long boards with dark seams, butt joints, a tone per board and grain running along them. */
function paintBoards(size: number, seed: number): PaintedFields {
  const look = BOARDS;
  const fields = blankFields(size, look.relief);
  const grain = stretchedNoise(size, look.grainCells[0], look.grainCells[1], seed);
  const blotch = mottle(size, look.blotchCells, seed + 2);
  for (let y = 0; y < size; y++) {
    const across = ((y + HALF) / size) * look.planksPerTile;
    const plank = Math.floor(across);
    const inPlank = across - plank;
    const edge = Math.min(inPlank, 1 - inPlank);
    const seam = 1 - ramp(0, look.seamWidth * look.planksPerTile, edge);
    const shift = hash(plank, 0, seed);
    const tone = (hash(plank, 1, seed) - HALF) * look.plankTone;
    for (let x = 0; x < size; x++) {
      const u = (x / size + shift) % 1;
      const along = (u * look.jointsPerTile) % 1;
      const joint = 1 - ramp(0, look.jointWidth * look.jointsPerTile, Math.min(along, 1 - along));
      const groove = Math.max(seam, joint);
      const grainAt = grain[y * size + Math.floor(u * size)] ?? 0;
      const i = y * size + x;
      const blotchAt = (blotch[i] ?? 0) - HALF;
      const wood =
        look.baseTone + tone + (grainAt - HALF) * look.grainTone + blotchAt * look.blotchTone;
      fields.tone[i] = wood * (1 - groove * look.grooveDarkening);
      fields.height[i] = (1 - groove) * (1 - look.grainHeight) + grainAt * look.grainHeight;
      fields.rough[i] =
        look.baseRough + (grainAt - HALF) * look.grainRough + groove * look.grooveRough;
    }
  }
  return fields;
}

/** Bare wood. */
const WOOD = {
  relief: 1.2,
  grainCells: [4, 110],
  blotchCells: 5,
  baseTone: 0.8,
  grainTone: 0.2,
  blotchTone: 0.12,
  baseRough: 0.52,
  grainRough: 0.2,
} as const;

/** Bare wood grain with no seams, for tables, stages and frames. */
function paintWood(size: number, seed: number): PaintedFields {
  const look = WOOD;
  const fields = blankFields(size, look.relief);
  const grain = stretchedNoise(size, look.grainCells[0], look.grainCells[1], seed);
  const blotch = mottle(size, look.blotchCells, seed + 2);
  for (let i = 0; i < grain.length; i++) {
    const at = grain[i] ?? 0;
    fields.tone[i] =
      look.baseTone + (at - HALF) * look.grainTone + ((blotch[i] ?? 0) - HALF) * look.blotchTone;
    fields.height[i] = at;
    fields.rough[i] = look.baseRough + (at - HALF) * look.grainRough;
  }
  return fields;
}

/** Woven cloth. */
const THREADS = {
  blotchCells: 7,
  baseTone: 0.78,
  roundTone: 0.14,
  fuzzTone: 0.14,
  blotchTone: 0.1,
  /** Every this many bands is darker. */
  darkBandEvery: 4,
  darkBandShade: 0.72,
  underHeight: 0.7,
  baseRough: 0.92,
  fuzzRough: 0.1,
} as const;

/** Fills a tile with threads going over and under each other, with `bands` as stripes of tone. */
function paintThreads(
  size: number,
  threads: number,
  bands: number,
  seed: number,
  normalStrength: number,
): PaintedFields {
  const look = THREADS;
  const fields = blankFields(size, normalStrength);
  const fuzz = tileNoise(size, FINE_NOISE_CELLS, seed);
  const blotch = mottle(size, look.blotchCells, seed + 3);
  for (let y = 0; y < size; y++) {
    const fv = ((y + HALF) / size) * threads;
    const cellY = Math.floor(fv);
    const band = Math.floor((y / size) * bands);
    const isDarkBand = bands > 0 && band % look.darkBandEvery === 0;
    for (let x = 0; x < size; x++) {
      const fu = ((x + HALF) / size) * threads;
      const cellX = Math.floor(fu);
      const over = (cellX + cellY) % 2 === 0;
      const round = Math.sin(Math.PI * (over ? fv - cellY : fu - cellX));
      const i = y * size + x;
      const fuzzAt = (fuzz[i] ?? 0) - HALF;
      const tone = look.baseTone + round * look.roundTone + fuzzAt * look.fuzzTone;
      const banded = isDarkBand ? tone * look.darkBandShade : tone;
      fields.tone[i] = banded + ((blotch[i] ?? 0) - HALF) * look.blotchTone;
      fields.height[i] = round * (over ? 1 : look.underHeight);
      fields.rough[i] = look.baseRough + fuzzAt * look.fuzzRough;
    }
  }
  return fields;
}

/** Waxed tiles. */
const LINO = {
  relief: 3,
  tiles: 4,
  groutWidth: 0.012,
  marbleCells: 8,
  baseTone: 0.8,
  tileTone: 0.08,
  marbleTone: 0.12,
  groutDarkening: 0.55,
  baseRough: 0.34,
  marbleRough: 0.12,
  groutRough: 0.4,
} as const;

/** Waxed floor tiles: a mottled tone each, dark grout, and a soft polish. */
function paintLino(size: number, seed: number): PaintedFields {
  const look = LINO;
  const fields = blankFields(size, look.relief);
  const marble = mottle(size, look.marbleCells, seed);
  for (let y = 0; y < size; y++) {
    const fv = ((y + HALF) / size) * look.tiles;
    const rowV = Math.floor(fv);
    const edgeV = Math.min(fv - rowV, 1 - (fv - rowV));
    for (let x = 0; x < size; x++) {
      const fu = ((x + HALF) / size) * look.tiles;
      const rowU = Math.floor(fu);
      const edge = Math.min(edgeV, fu - rowU, 1 - (fu - rowU));
      const grout = 1 - ramp(0, look.groutWidth * look.tiles, edge);
      const i = y * size + x;
      const veined = marble[i] ?? 0;
      const tileAt = hash(rowU, rowV, seed) - HALF;
      const tone = look.baseTone + tileAt * look.tileTone + (veined - HALF) * look.marbleTone;
      fields.tone[i] = tone * (1 - grout * look.groutDarkening);
      fields.height[i] = 1 - grout;
      fields.rough[i] = look.baseRough + veined * look.marbleRough + grout * look.groutRough;
    }
  }
  return fields;
}

/** Soaked ground. */
const WET = {
  relief: 0.7,
  poolCells: 3,
  gritCells: 18,
  waterFrom: 0.42,
  waterTo: 0.66,
  baseTone: 0.82,
  gritTone: 0.12,
  waterDarkening: 0.16,
  dryRough: 0.3,
  gritRough: 0.16,
  waterRough: 0.1,
} as const;

/** Soaked ground: dark and glistening, with broad patches of standing water almost like a mirror. */
function paintWet(size: number, seed: number): PaintedFields {
  const look = WET;
  const fields = blankFields(size, look.relief);
  const pools = mottle(size, look.poolCells, seed);
  const grit = mottle(size, look.gritCells, seed + 5);
  for (let i = 0; i < pools.length; i++) {
    const water = ramp(look.waterFrom, look.waterTo, pools[i] ?? 0);
    const at = grit[i] ?? 0;
    const tone = look.baseTone + (at - HALF) * look.gritTone;
    fields.tone[i] = tone * (1 - water * look.waterDarkening);
    fields.height[i] = at * (1 - water);
    fields.rough[i] = (look.dryRough + at * look.gritRough) * (1 - water) + look.waterRough * water;
  }
  return fields;
}

/** Pile carpet. */
const CARPET = {
  relief: 0.8,
  pileCells: 160,
  wearCells: 5,
  baseTone: 0.86,
  pileTone: 0.16,
  wearTone: 0.14,
  baseRough: 0.96,
  pileRough: 0.04,
} as const;

/** Thick pile carpet, with no sheen at all. */
function paintCarpet(size: number, seed: number): PaintedFields {
  const look = CARPET;
  const fields = blankFields(size, look.relief);
  const pile = tileNoise(size, look.pileCells, seed);
  const wear = mottle(size, look.wearCells, seed + 4);
  for (let i = 0; i < pile.length; i++) {
    const at = pile[i] ?? 0;
    fields.tone[i] =
      look.baseTone + (at - HALF) * look.pileTone + ((wear[i] ?? 0) - HALF) * look.wearTone;
    fields.height[i] = at;
    fields.rough[i] = look.baseRough + at * look.pileRough;
  }
  return fields;
}

/** Polished panels. */
const PANELS = {
  relief: 2,
  rows: 2,
  seamWidth: 0.004,
  brushCells: [3, 160],
  baseTone: 0.9,
  brushTone: 0.06,
  seamDarkening: 0.7,
  brushHeight: 0.1,
  baseRough: 0.24,
  brushRough: 0.1,
  seamRough: 0.5,
} as const;

/** Polished studio panels with fine seams and faint brushing. */
function paintPanels(size: number, seed: number): PaintedFields {
  const look = PANELS;
  const fields = blankFields(size, look.relief);
  const brushed = stretchedNoise(size, look.brushCells[0], look.brushCells[1], seed);
  for (let y = 0; y < size; y++) {
    const fv = ((y + HALF) / size) * look.rows;
    const edgeV = Math.min(fv - Math.floor(fv), Math.ceil(fv) - fv);
    for (let x = 0; x < size; x++) {
      const fu = ((x + HALF) / size) * look.rows;
      const edge = Math.min(edgeV, fu - Math.floor(fu), Math.ceil(fu) - fu);
      const seam = 1 - ramp(0, look.seamWidth * look.rows, edge);
      const i = y * size + x;
      const at = brushed[i] ?? 0;
      const tone = look.baseTone + (at - HALF) * look.brushTone;
      fields.tone[i] = tone * (1 - seam * look.seamDarkening);
      fields.height[i] = (1 - seam) * (1 - look.brushHeight) + at * look.brushHeight;
      fields.rough[i] = look.baseRough + at * look.brushRough + seam * look.seamRough;
    }
  }
  return fields;
}

/** What plaster and earth share. */
const MOTTLED = { relief: 0.8, baseTone: 0.82, gritTone: 0.05, roughRange: 0.1 } as const;
const PLASTER = { cells: 9, depth: 0.2, roughness: 0.86 } as const;
const EARTH = { cells: 5, depth: 0.4, roughness: 0.94 } as const;

/** Soft mottling at some scale, for plaster and packed earth. */
function paintMottle(
  size: number,
  seed: number,
  { cells, depth, roughness }: { cells: number; depth: number; roughness: number },
): PaintedFields {
  const fields = blankFields(size, MOTTLED.relief);
  const broad = mottle(size, cells, seed);
  const grit = tileNoise(size, FINE_NOISE_CELLS, seed + 7);
  for (let i = 0; i < broad.length; i++) {
    const at = broad[i] ?? 0;
    const gritAt = grit[i] ?? 0;
    fields.tone[i] = MOTTLED.baseTone + (at - HALF) * depth + (gritAt - HALF) * MOTTLED.gritTone;
    fields.height[i] = at * HALF + gritAt * HALF;
    fields.rough[i] = roughness + (at - HALF) * MOTTLED.roughRange;
  }
  return fields;
}

const WEAVE_THREADS = 8;
const WEAVE_RELIEF = 2.5;
const WOVEN_THREADS = 72;
const WOVEN_BANDS = 12;
const WOVEN_RELIEF = 3;

/** Paints the fields of one kind. */
function paintKind(kind: MapKind, size: number, seed: number): PaintedFields {
  switch (kind) {
    case 'boards':
      return paintBoards(size, seed);
    case 'woven':
      return paintThreads(size, WOVEN_THREADS, WOVEN_BANDS, seed, WOVEN_RELIEF);
    case 'lino':
      return paintLino(size, seed);
    case 'wet':
      return paintWet(size, seed);
    case 'carpet':
      return paintCarpet(size, seed);
    case 'panel':
      return paintPanels(size, seed);
    case 'wood':
      return paintWood(size, seed);
    case 'weave':
      return paintThreads(size, WEAVE_THREADS, 0, seed, WEAVE_RELIEF);
    case 'plaster':
      return paintMottle(size, seed, PLASTER);
    case 'earth':
      return paintMottle(size, seed, EARTH);
  }
}

/** Packs a 0..1 field into RGBA bytes: all channels the value, opaque. */
function fieldToBytes(field: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(field.length * CHANNELS);
  for (let i = 0; i < field.length; i++) {
    const value = Math.round(Math.min(1, Math.max(0, field[i] ?? 0)) * BYTE_MAX);
    const start = i * CHANNELS;
    bytes[start] = value;
    bytes[start + 1] = value;
    bytes[start + 2] = value;
    bytes[start + 3] = BYTE_MAX;
  }
  return bytes;
}

/** Paints one kind's maps at a size; the same inputs always give the same bytes. */
export function generateMaps(kind: MapKind, size: number): SurfaceMaps {
  const seed = MAP_KINDS.indexOf(kind) + 1;
  const fields = paintKind(kind, size, seed);
  const strength = fields.normalStrength * (size / REFERENCE_SIZE);
  return {
    size,
    albedo: fieldToBytes(fields.tone),
    normal: heightsToNormals(fields.height, size, strength),
    surface: fieldToBytes(fields.rough),
  };
}
