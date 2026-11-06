/**
 * Fresh randomness for the app layer, from the browser's crypto source. The core stays pure and
 * only ever receives the resulting integers, so a match can still be replayed from its seed.
 */

/** Keeps a seed a positive 31-bit integer, so adding an offset to it stays exact. */
const SEED_MASK = 0x7fffffff;

/** Returns a new match seed, also usable as a random draw. */
export function randomSeed(): number {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return value & SEED_MASK;
}
