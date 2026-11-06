/**
 * Picks the arena for a match. Each stage is a recipe in src/render/arenas, and this table is the
 * only place that knows them all, so the match view just asks for an id. A built arena is expensive and
 * holds its uploads, so the last few go back on a shelf for the next match, which is what a rematch is.
 */

import type { ArenaId } from '../core/matchTypes';
import { ASSEMBLY_HALL } from './arenas/assemblyHall';
import { COUNTING_HALL } from './arenas/countingHall';
import { DEBATE_STUDIO } from './arenas/debateStudio';
import { type Arena, type ArenaRecipe, buildArena } from './arenas/kit';
import { MONSOON_STAGE } from './arenas/monsoonStage';
import { PACKED_RALLY } from './arenas/packedRally';
import { RALLY_GROUND } from './arenas/rallyGround';
import type { ArenaLights } from './lighting';
import { SET_PIECE_MAP_SIZE } from './materials';
import type { MapKind } from './proceduralMaps';
import type { QualityConfig } from './quality';
import { paintAhead } from './surfaceTextures';

export type { Arena } from './arenas/kit';

const RECIPES: Readonly<Record<ArenaId, ArenaRecipe>> = {
  rallyGround: RALLY_GROUND,
  packedRally: PACKED_RALLY,
  countingHall: COUNTING_HALL,
  monsoonStage: MONSOON_STAGE,
  assemblyHall: ASSEMBLY_HALL,
  debateStudio: DEBATE_STUDIO,
};

/** What each arena's fighting floor is made of. */
export const ARENA_FLOOR_MAPS: Readonly<Record<ArenaId, MapKind>> = {
  rallyGround: 'boards',
  packedRally: 'woven',
  countingHall: 'lino',
  monsoonStage: 'wet',
  assemblyHall: 'carpet',
  debateStudio: 'panel',
};

/** The surfaces any set piece may use. */
const SET_MAP_KINDS: readonly MapKind[] = ['wood', 'carpet', 'plaster', 'earth'];
/** How many built arenas wait on the shelf. */
const SHELF_SIZE = 2;

/** An arena on the shelf. */
interface ShelvedArena {
  key: string;
  arena: Arena;
}

const shelf: ShelvedArena[] = [];

/** Which shelved arena suits an id and tier: one with the tier's textures. */
function shelfKey(id: ArenaId, quality: QualityConfig): string {
  return `${id}:${quality.textureSize}:${quality.anisotropy}`;
}

/** How an arena is lit, without building it. */
export function arenaLights(id: ArenaId): ArenaLights {
  return RECIPES[id].lights;
}

/** Paints what an arena's surfaces need ahead of time, off the main thread where it can. */
export async function paintArenaMaps(id: ArenaId, quality: QualityConfig): Promise<void> {
  const setSize = Math.min(quality.textureSize, SET_PIECE_MAP_SIZE);
  await Promise.all([
    paintAhead(ARENA_FLOOR_MAPS[id], quality.textureSize),
    ...SET_MAP_KINDS.map((kind) => paintAhead(kind, setSize)),
  ]);
}

/** An arena for a match: the shelf's if it has one at this tier, or else a new one. */
export function takeArena(id: ArenaId, quality: QualityConfig): Arena {
  const key = shelfKey(id, quality);
  const index = shelf.findIndex((entry) => entry.key === key);
  const [found] = index < 0 ? [] : shelf.splice(index, 1);
  const arena = found?.arena ?? buildArena(RECIPES[id], quality);
  arena.applyQuality(quality);
  return arena;
}

/** Puts an arena back for later, letting go of the oldest when the shelf is full. */
export function shelveArena(id: ArenaId, quality: QualityConfig, arena: Arena): void {
  shelf.push({ key: shelfKey(id, quality), arena });
  while (shelf.length > SHELF_SIZE) shelf.shift()?.arena.dispose();
}
