/**
 * Which procedural maps each arena uses and at what sizes, as plain data. It stays free of Three.js, so
 * the worker can start painting from the moment the title has painted, before the 3D half has loaded.
 */

import type { ArenaId } from '../core/matchTypes';
import type { MapKind } from './proceduralMaps';

/** One map to paint. */
export interface MapRequest {
  kind: MapKind;
  size: number;
}

/** What each arena's fighting floor is made of; a test holds this to the recipes. */
export const ARENA_FLOOR_MAPS: Readonly<Record<ArenaId, MapKind>> = {
  rallyGround: 'boards',
  packedRally: 'woven',
  countingHall: 'lino',
  monsoonStage: 'wet',
  assemblyHall: 'carpet',
  debateStudio: 'panel',
};

/** Set pieces stand far back, so their detail maps stop here; only the floor takes a tier's full size. */
export const SET_PIECE_MAP_SIZE = 512;
/** Side of the cloth weave on every figure, in texels. */
export const WEAVE_SIZE = 256;
/** The surfaces any set piece may use. */
const SET_MAP_KINDS: readonly MapKind[] = ['wood', 'carpet', 'plaster', 'earth'];

/** Everything an arena needs painted, at a tier's texture size. */
export function mapsForArena(arena: ArenaId, textureSize: number): MapRequest[] {
  const setSize = Math.min(textureSize, SET_PIECE_MAP_SIZE);
  return [
    { kind: 'weave', size: WEAVE_SIZE },
    { kind: ARENA_FLOOR_MAPS[arena], size: textureSize },
    ...SET_MAP_KINDS.map((kind) => ({ kind, size: setSize })),
  ];
}
