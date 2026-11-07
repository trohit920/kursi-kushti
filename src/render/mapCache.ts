/**
 * The bytes of procedural maps painted ahead of time, each kind and size once. It stays free of Three.js,
 * so painting can begin before the 3D half of the game has loaded.
 */

import type { ArenaId } from '../core/matchTypes';
import { type MapRequest, mapsForArena, WEAVE_SIZE } from './arenaMaps';
import { ByteBudgetCache } from './byteBudgetCache';
import { paintMaps } from './mapPainter';
import type { MapKind, SurfaceMaps } from './proceduralMaps';
import { paintedMapLimit } from './qualitySetting';
import { noteStartProgress } from './startProgress';

const painted = new ByteBudgetCache<SurfaceMaps>(paintedMapLimit);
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
    noteStartProgress();
  });
  painting.set(key, started);
  return started;
}

/** Paints all an arena needs at a tier's texture size; resolves when it is ready. */
export async function paintArenaMaps(arena: ArenaId, textureSize: number): Promise<void> {
  await Promise.all(mapsForArena(arena, textureSize).map(paintAhead));
}

/**
 * Keeps an arena's maps from being let go while a match is built on them, so the build never finds one
 * missing and paints it on the main thread. The result lets them go again.
 */
export function holdArenaMaps(arena: ArenaId, textureSize: number): () => void {
  const keys = mapsForArena(arena, textureSize).map(({ kind, size }) => paintKey(kind, size));
  for (const key of keys) painted.hold(key);
  return () => {
    for (const key of keys) painted.release(key);
  };
}

/** Paints the cloth weave every figure wears, which even a menu stage needs; it is never let go. */
export function paintWeave(): Promise<void> {
  painted.hold(paintKey('weave', WEAVE_SIZE));
  return paintAhead({ kind: 'weave', size: WEAVE_SIZE });
}

/** A map's bytes if they have been painted. */
export function paintedMaps(kind: MapKind, size: number): SurfaceMaps | undefined {
  return painted.get(paintKey(kind, size));
}
