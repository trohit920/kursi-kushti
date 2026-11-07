/**
 * The screens of making your own fighter: the creator with its live preview, and the saves it leads to.
 * It holds the wiring only; the rules of a custom fighter live in the core and the screen in the UI.
 */

import { type CustomFighterSpec, newCustomId } from '../core/customFighter';
import type { FighterDef } from '../core/types';
import type { Screen } from '../ui/router';
import { creatorScreen } from '../ui/screens/creator';
import type { SelectMode } from '../ui/selectModel';
import type { SaveKeeper } from './saveKeeper';
import { randomSeed } from './seed';
import type { StageView } from './stageSlot';

/** Stage slots on the creator: the preview sits clear of the panel on the left. */
const CREATOR_ANCHORS = [0.64, 0.64] as const;

/** What the creator flow needs from the rest of the app. */
export interface CreatorHost {
  keeper: SaveKeeper;
  /** The shared menu stage, for the live preview. */
  stage: StageView;
  /** Shows a screen with the live stage behind it and returns the stage. */
  showWithStage(screen: Screen, anchors: readonly [number, number]): StageView;
  showSelect(mode: SelectMode, focusId?: string): void;
  /** Forgets where the select cursor was, after a deletion. */
  forgetCursor(): void;
}

/** Shows the creator and stores what it makes. */
export class CreatorFlow {
  private readonly host: CreatorHost;

  constructor(host: CreatorHost) {
    this.host = host;
  }

  /** Shows the creator for a new fighter, or for one the player made, with a live preview. */
  show(mode: SelectMode, editingId: string | null): void {
    const { keeper } = this.host;
    const editing = keeper.save.customFighters.find((spec) => spec.id === editingId) ?? null;
    const screen = creatorScreen({
      editing,
      newId: () =>
        newCustomId(
          keeper.save.customFighters.map((spec) => spec.id),
          randomSeed(),
        ),
      preview: (def: FighterDef) => this.host.stage.show(0, def),
      onSave: (spec) => this.save(mode, spec),
      onDelete: (id) => this.remove(mode, id),
      onBack: () => this.host.showSelect(mode, editing?.id),
    });
    this.host.showWithStage(screen, CREATOR_ANCHORS);
    this.host.stage.show(1, null);
  }

  /** Stores a made or edited fighter and returns to select with it under the cursor. */
  private save(mode: SelectMode, spec: CustomFighterSpec): void {
    this.host.keeper.saveCustom(spec);
    this.host.showSelect(mode, spec.id);
  }

  /** Deletes a made fighter. Its leaderboard entries stay and read as retired. */
  private remove(mode: SelectMode, id: string): void {
    this.host.keeper.deleteCustom(id);
    this.host.forgetCursor();
    this.host.showSelect(mode);
  }
}
