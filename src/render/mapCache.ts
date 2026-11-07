/**
 * The bytes of procedural maps painted ahead of time, each kind and size once. It stays free of Three.js,
 * so painting can begin before the 3D half of the game has loaded.
 */

import type { ArenaId } from '../core/matchTypes';
import { type MapRequest, mapsForArena, WEAVE_SIZE } from './arenaMaps';
import { ByteBudgetCache } from './byteBudgetCache';
import { paintMaps } from './mapPainter';
import type { MapKind, SurfaceMaps } from './proceduralMaps';

/** Most bytes of painted maps kept, which is every arena at a phone's tiers with room to spare. */
const PAINTED_BYTES_LIMIT = 48 * 1024 * 1024;

const painted = new ByteBudgetCache<SurfaceMaps>(PAINTED_BYTES_LIMIT);
const painting = new Map<string, Promise<void>>();

/** The key of a kind's bytes at a size. */
function paintKey(kind: MapKind, size: number): string {
  return `${kind}:${size}`;
}

/** The bytes one surface's maps hold. */
function mapBytes(maps: SurfaceMaps): number {
  return maps.albedo.byteLength + maps.normal.byteLength + maps.surface.byteLength;
}

/** Paints a map ahead of time, once; resolves when its bytes are ready. */
function paintAhead({ kind, size }: MapRequest): Promise<void> {
  const key = paintKey(kind, size);
  if (painted.get(key) !== undefined) return Promise.resolve();
  const running = painting.get(key);
  if (running !== undefined) return running;
  const started = paintMaps(kind, size).then((maps) => {
    painted.set(key, maps, mapBytes(maps));
    painting.delete(key);
  });
  painting.set(key, started);
  return started;
}

/** Paints all an arena needs at a tier's texture size; resolves when it is ready. */
export async function paintArenaMaps(arena: ArenaId, textureSize: number): Promise<void> {
  await Promise.all(mapsForArena(arena, textureSize).map(paintAhead));
}

/** Paints the cloth weave every figure wears, which even a menu stage needs. */
export function paintWeave(): Promise<void> {
  return paintAhead({ kind: 'weave', size: WEAVE_SIZE });
}

/** A map's bytes if they have been painted. */
export function paintedMaps(kind: MapKind, size: number): SurfaceMaps | undefined {
  return painted.get(paintKey(kind, size));
}
