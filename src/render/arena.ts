/**
 * Picks the arena for a match. Each stage is a recipe in src/render/arenas, and this table is the
 * only place that knows them all, so the match view just asks for an id.
 */

import type { ArenaId } from '../core/matchTypes';
import { ASSEMBLY_HALL } from './arenas/assemblyHall';
import { COUNTING_HALL } from './arenas/countingHall';
import { DEBATE_STUDIO } from './arenas/debateStudio';
import { type Arena, type ArenaRecipe, buildArena } from './arenas/kit';
import { MONSOON_STAGE } from './arenas/monsoonStage';
import { PACKED_RALLY } from './arenas/packedRally';
import { RALLY_GROUND } from './arenas/rallyGround';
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

/** Builds an arena by id, at a quality tier. */
export function createArena(id: ArenaId, quality: QualityConfig): Arena {
  return buildArena(RECIPES[id], quality);
}
