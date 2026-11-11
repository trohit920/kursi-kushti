/**
 * Chooses how a fighter is drawn: from its 3D model when it has one and the model has arrived, or as the
 * built figure otherwise. A model that cannot be made into a rig falls back the same way, with a warning
 * naming the fighter, so a broken file never stops a match.
 */

import type { FighterVisual } from '../core/types';
import { avatarOf } from './avatarCatalog';
import { loadedAvatar } from './avatarLoader';
import { AvatarBuildError, createMeshRig } from './meshRig';
import { createRig, type FighterRig } from './rig';

/** The rig of a fighter: its model's when loaded, else its built figure. */
export function createFighterRig(fighterId: string | null, visual: FighterVisual): FighterRig {
  const entry = fighterId === null ? null : avatarOf(fighterId);
  const asset = fighterId === null ? null : loadedAvatar(fighterId);
  if (entry === null || asset === null) return createRig(visual);
  try {
    return createMeshRig(asset, entry, visual);
  } catch (error) {
    if (!(error instanceof AvatarBuildError)) throw error;
    console.warn(`${error.message} The built figure stands in for ${fighterId}.`);
    return createRig(visual);
  }
}
