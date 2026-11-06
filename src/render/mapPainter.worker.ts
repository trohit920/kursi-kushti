/**
 * Paints procedural surface maps away from the main thread. The maps are plain bytes from pure maths, so
 * no canvas is needed here: a request comes in, and the bytes go back without being copied.
 */

import { generateMaps, type MapKind } from './proceduralMaps';

/** What is asked for. */
export interface PaintRequest {
  id: number;
  kind: MapKind;
  size: number;
}

/** The part of a worker's global scope used here; the page's type library does not describe it. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<PaintRequest>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = ({ data }) => {
  const maps = generateMaps(data.kind, data.size);
  scope.postMessage({ id: data.id, maps }, [
    maps.albedo.buffer,
    maps.normal.buffer,
    maps.surface.buffer,
  ]);
};
