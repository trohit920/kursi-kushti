/**
 * Asks the worker for procedural maps, so painting never holds up the main thread. Where a worker cannot
 * start, the same pure painter runs on the main thread in its own task instead.
 */

import type { PaintRequest } from './mapPainter.worker';
import { generateMaps, type MapKind, type SurfaceMaps } from './proceduralMaps';

/** What the worker answers. */
interface PaintReply {
  id: number;
  maps: SurfaceMaps;
}

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, PaintRequest & { resolve(maps: SurfaceMaps): void }>();

/** Paints on the main thread, a turn from now. */
function paintHere(kind: MapKind, size: number): Promise<SurfaceMaps> {
  return new Promise((resolve) => setTimeout(() => resolve(generateMaps(kind, size)), 0));
}

/** The worker broke: everything still waiting is painted here. */
function failOver(): void {
  worker = null;
  for (const { kind, size, resolve } of waiting.values()) {
    void paintHere(kind, size).then(resolve);
  }
  waiting.clear();
}

/** Starts the worker the first time; null when this browser cannot. */
function painter(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./mapPainter.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
    return worker;
  }
  worker.onmessage = ({ data }: MessageEvent<PaintReply>) => {
    waiting.get(data.id)?.resolve(data.maps);
    waiting.delete(data.id);
  };
  worker.onerror = failOver;
  return worker;
}

/** Paints one kind of surface at a size, off the main thread when it can. */
export function paintMaps(kind: MapKind, size: number): Promise<SurfaceMaps> {
  const active = painter();
  if (active === null) return paintHere(kind, size);
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, { id, kind, size, resolve });
    active.postMessage({ id, kind, size } satisfies PaintRequest);
  });
}
