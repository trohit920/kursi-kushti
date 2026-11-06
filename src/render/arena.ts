/**
 * Picks the arena for a match. Each stage is a recipe in src/render/arenas, and this table is the
 * only place that knows them all, so the match view just asks for an id. A built arena is expensive and
 * holds its uploads, so the last few go back on a shelf for the next match, which is what a rematch is.
 */

import type { ArenaId } from '../core/matchTypes';
import { ASSEMBLY_HALL } from './arenas/assemblyHall';
import { COUNTING_HALL } from './arenas/countingHall';
import { DEBATE_STUDIO } from './arenas/debateStudio';
import { type Arena, type ArenaRecipe, type BuildPace, buildArena } from './arenas/kit';
import { MONSOON_STAGE } from './arenas/monsoonStage';
import { PACKED_RALLY } from './arenas/packedRally';
import { RALLY_GROUND } from './arenas/rallyGround';
import type { ArenaLights } from './lighting';
import type { QualityConfig } from './quality';

export type { Arena } from './arenas/kit';

const RECIPES: Readonly<Record<ArenaId, ArenaRecipe>> = {
  rallyGround: RALLY_GROUND,
  packedRally: PACKED_RALLY,
  countingHall: COUNTING_HALL,
  monsoonStage: MONSOON_STAGE,
  assemblyHall: ASSEMBLY_HALL,
  debateStudio: DEBATE_STUDIO,
};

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

/** An arena for a match: the shelf's if it has one at this tier, or else a new one, built in steps. */
export async function takeArena(
  id: ArenaId,
  quality: QualityConfig,
  pace: BuildPace,
): Promise<Arena> {
  const key = shelfKey(id, quality);
  const index = shelf.findIndex((entry) => entry.key === key);
  const [found] = index < 0 ? [] : shelf.splice(index, 1);
  const arena = found?.arena ?? (await buildArena(RECIPES[id], quality, pace));
  arena.applyQuality(quality);
  return arena;
}

/** Puts an arena back for later, letting go of the oldest when the shelf is full. */
export function shelveArena(id: ArenaId, quality: QualityConfig, arena: Arena): void {
  shelf.push({ key: shelfKey(id, quality), arena });
  while (shelf.length > SHELF_SIZE) shelf.shift()?.arena.dispose();
}
