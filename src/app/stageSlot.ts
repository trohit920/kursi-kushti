/**
 * The menu stage as the flow sees it. The real stage needs the heavy half of the game and a reflection
 * map, which may not be ready when a screen opens, so this remembers what is wanted and applies it the
 * moment the stage can exist. Without WebGL the menus simply show no fighters.
 */

import type { FighterDef } from '../core/types';
import { whenQuiet } from '../render/inputQuiet';
import type { PortraitStage, StageAnchors, StageMood } from '../render/portrait';
import { WebGlUnavailableError } from '../render/webglError';
import { WorkStoppedError } from '../render/workSlices';
import { loadRuntime, runtimeIfLoaded } from './lazyRuntime';

const SIDES = [0, 1] as const;
/** A cold stage waits for this pause in the player's input, as opening it holds the page, in ms. */
const STAGE_QUIET_MS = 800;

/** What a slot should show. */
interface WantedFighter {
  def: FighterDef | null;
  mood: StageMood;
}

/** What screens may ask of the stage. */
export interface StageView {
  /** Puts a fighter on a slot's podium in a mood, or clears the slot with null. */
  show(side: 0 | 1, def: FighterDef | null, mood?: StageMood): void;
}

/** The stage of the current screen, real as soon as it can be. */
export class StageSlot implements StageView {
  private real: PortraitStage | null = null;
  private open = false;
  private creating = false;
  private parent: HTMLElement | null = null;
  private anchors: StageAnchors = [0, 0];
  private readonly wanted: [WantedFighter, WantedFighter] = [
    { def: null, mood: 'ready' },
    { def: null, mood: 'ready' },
  ];

  /** A screen with a stage is about to show. */
  acquire(anchors: StageAnchors): void {
    this.open = true;
    this.anchors = anchors;
    if (this.real === null) this.tryCreate();
    else this.real.setAnchors(anchors);
  }

  /** Moves the stage into a screen, behind its type. */
  attachTo(parent: HTMLElement): void {
    this.parent = parent;
    this.real?.attachTo(parent);
  }

  /** Puts a fighter on a slot's podium in a mood, or clears the slot with null. */
  show(side: 0 | 1, def: FighterDef | null, mood: StageMood = 'ready'): void {
    this.wanted[side] = { def, mood };
    this.real?.show(side, def, mood);
  }

  /** Takes the stage down. */
  release(): void {
    this.open = false;
    this.parent = null;
    this.wanted[0] = { def: null, mood: 'ready' };
    this.wanted[1] = { def: null, mood: 'ready' };
    this.real?.dispose();
    this.real = null;
  }

  /** Makes the real stage as soon as it can; only one try runs at a time. */
  private tryCreate(): void {
    if (this.creating) return;
    this.creating = true;
    this.create()
      .catch((error: unknown) => {
        console.warn('The menu stage could not load; the menus carry on without fighters.', error);
      })
      .finally(() => {
        this.creating = false;
      });
  }

  /** Waits for the heavy half and the stage, then applies whatever the screen wants by then. */
  private async create(): Promise<void> {
    if (runtimeIfLoaded()?.stageIsWarm() !== true) {
      await whenQuiet(STAGE_QUIET_MS, () => !this.open);
      if (!this.open) return;
    }
    const runtime = await loadRuntime();
    let stage: PortraitStage;
    try {
      stage = await runtime.createStage();
    } catch (error) {
      if (error instanceof WebGlUnavailableError || error instanceof WorkStoppedError) return;
      throw error;
    }
    if (!this.open) {
      stage.dispose();
      return;
    }
    this.real = stage;
    this.real.setAnchors(this.anchors);
    if (this.parent !== null) this.real.attachTo(this.parent);
    for (const side of SIDES) {
      const { def, mood } = this.wanted[side];
      if (def !== null) this.real.show(side, def, mood);
    }
  }
}
