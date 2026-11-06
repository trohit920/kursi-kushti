/**
 * Seeded, tiling noise for procedural surfaces: a hash, a smooth ramp, value noise with its own cell
 * count on each axis, and a two-octave blend. Pure numbers, so a surface looks the same every time.
 */

/** Hash multipliers (from Mulberry32) that scatter lattice cells from a seed. */
const HASH_A = 0x6d2b79f5;
const HASH_B = 1597334677;
const HASH_C = 3812015801;
const UINT32_RANGE = 4294967296;
const HASH_SHIFT_A = 15;
const HASH_SHIFT_B = 13;

/** Second octave of mottling: how much finer it is, and its share of the blend. */
const MOTTLE_OCTAVE = 3;
const MOTTLE_DETAIL = 0.35;

/** A number in 0..1 that depends only on its inputs. */
export function hash(x: number, y: number, seed: number): number {
  let state = Math.imul(x + 1, HASH_B) ^ Math.imul(y + 1, HASH_C) ^ Math.imul(seed + 1, HASH_A);
  state = Math.imul(state ^ (state >>> HASH_SHIFT_A), state | 1);
  state ^= state + Math.imul(state ^ (state >>> HASH_SHIFT_B), state | 1);
  return ((state ^ (state >>> HASH_SHIFT_A)) >>> 0) / UINT32_RANGE;
}

/** Eases 0..1 so neighbouring noise cells join without creases. */
function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

/** A hermite ramp from 0 below `from` to 1 above `to`. */
export function ramp(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Tiling value noise in 0..1 with its own cell count along each axis, for streaks like wood grain. */
export function stretchedNoise(
  size: number,
  cellsX: number,
  cellsY: number,
  seed: number,
): Float32Array {
  const lattice = new Float32Array(cellsX * cellsY);
  for (let y = 0; y < cellsY; y++) {
    for (let x = 0; x < cellsX; x++) lattice[y * cellsX + x] = hash(x, y, seed);
  }
  const field = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cellsY;
    const y0 = Math.floor(fy);
    const ty = ease(fy - y0);
    const row0 = y0 * cellsX;
    const row1 = ((y0 + 1) % cellsY) * cellsX;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cellsX;
      const x0 = Math.floor(fx);
      const tx = ease(fx - x0);
      const x1 = (x0 + 1) % cellsX;
      const a = (lattice[row0 + x0] ?? 0) * (1 - tx) + (lattice[row0 + x1] ?? 0) * tx;
      const b = (lattice[row1 + x0] ?? 0) * (1 - tx) + (lattice[row1 + x1] ?? 0) * tx;
      field[y * size + x] = a * (1 - ty) + b * ty;
    }
  }
  return field;
}

/** Tiling value noise in 0..1 over a square of cells. */
export function tileNoise(size: number, cells: number, seed: number): Float32Array {
  return stretchedNoise(size, cells, cells, seed);
}

/** Two octaves of noise blended, 0 to 1, for natural-looking mottling. */
export function mottle(size: number, cells: number, seed: number): Float32Array {
  const low = tileNoise(size, cells, seed);
  const high = tileNoise(size, cells * MOTTLE_OCTAVE, seed + 1);
  for (let i = 0; i < low.length; i++) {
    low[i] = (low[i] ?? 0) * (1 - MOTTLE_DETAIL) + (high[i] ?? 0) * MOTTLE_DETAIL;
  }
  return low;
}
