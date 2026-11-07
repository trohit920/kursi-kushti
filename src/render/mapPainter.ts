/**
 * Asks the worker for procedural maps, so painting never holds up the main thread. Where a worker cannot
 * start, stops answering or breaks, the same pure painter runs on the main thread in its own tasks.
 */

import type { PaintRequest } from './mapPainter.worker';
import { generateMaps, type MapKind, type SurfaceMaps } from './proceduralMaps';

/** With work waiting, this long with no answer means the worker is stuck, in ms. */
const WORKER_SILENCE_MS = 8000;

/** Nothing runs here: it only gives the check for module workers something to start. */
const BLANK_WORKER_URL = 'data:text/javascript,';

/** What the worker answers. */
interface PaintReply {
  id: number;
  maps: SurfaceMaps;
}

let worker: Worker | null | undefined;
let nextId = 1;
let watchdog: ReturnType<typeof setTimeout> | undefined;
const waiting = new Map<number, PaintRequest & { resolve(maps: SurfaceMaps): void }>();

/** Paints on the main thread, a turn from now. */
function paintHere(kind: MapKind, size: number): Promise<SurfaceMaps> {
  return new Promise((resolve) => setTimeout(() => resolve(generateMaps(kind, size)), 0));
}

/** The worker broke or went quiet: everything still waiting is painted here, and it is let go. */
function failOver(): void {
  clearTimeout(watchdog);
  worker?.terminate();
  worker = null;
  for (const { kind, size, resolve } of waiting.values()) {
    void paintHere(kind, size).then(resolve);
  }
  waiting.clear();
}

/** Restarts the wait for the worker's next answer, while any work is out. */
function watchWorker(): void {
  clearTimeout(watchdog);
  if (waiting.size > 0) watchdog = setTimeout(failOver, WORKER_SILENCE_MS);
}

/** Whether this browser can start a module worker: one that reads the option asks for it. */
function moduleWorkersWork(): boolean {
  let asked = false;
  const probe: WorkerOptions = {
    get type(): WorkerType {
      asked = true;
      return 'module';
    },
  };
  try {
    new Worker(BLANK_WORKER_URL, probe).terminate();
  } catch {
    return asked;
  }
  return asked;
}

/** Starts the worker the first time; null when this browser cannot. */
function painter(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker !== 'function' || !moduleWorkersWork()) {
    worker = null;
    return worker;
  }
  try {
    worker = new Worker(new URL('./mapPainter.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
    return worker;
  }
  worker.onmessage = ({ data }: MessageEvent<PaintReply>) => {
    waiting.get(data.id)?.resolve(data.maps);
    waiting.delete(data.id);
    watchWorker();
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
    watchWorker();
  });
}
