/**
 * What a match's rules add to the scene, so the match view stays about fighters and the camera: the
 * safe floor of No Man Standing and the props of TLC, each built the first time it is needed, plus the
 * floor points the camera should keep in view, including a fighter laid flat. Classic adds nothing.
 */

import type * as THREE from 'three';
import { DIRECTION_SCALE } from '../core/geometry';
import type { MatchRules, RulesKind } from '../core/modes/modeTypes';
import type { FighterState } from '../core/types';
import type { FrameSubjects } from './cameraFraming';
import { ItemsView } from './itemsView';
import { SafeFloorView } from './safeFloorView';
import { worldToSceneX, worldToSceneZ } from './viewMath';

/** How far a flat fighter's head lies behind its feet, in world units. */
const FLAT_BODY_LENGTH = 200;
/** How far an item and its floor ring reach from its spot, in world units, so none of it crops. */
const ITEM_REACH = 105;

/** Owns the mode's own scenery for one match. */
export class ModeView {
  private readonly scene: THREE.Scene;
  private readonly hands: readonly [THREE.Group, THREE.Group];
  private readonly reduceMotion: () => boolean;
  private items: ItemsView | null = null;
  private floor: SafeFloorView | null = null;

  constructor(
    scene: THREE.Scene,
    hands: readonly [THREE.Group, THREE.Group],
    reduceMotion: () => boolean,
  ) {
    this.scene = scene;
    this.hands = hands;
    this.reduceMotion = reduceMotion;
  }

  /** Builds the scenery of a match's rules ahead of time, so nothing is made once it is under way. */
  prepare(kind: RulesKind | null): void {
    if (kind === 'nomans') this.floor ??= new SafeFloorView(this.scene, this.reduceMotion);
    if (kind === 'tlc') this.items ??= new ItemsView(this.scene, this.hands);
  }

  /** Shows the rules as they stand; moveProp says whose hand a move's own prop has taken. */
  sync(rules: MatchRules, tick: number, moveProp: readonly [boolean, boolean]): void {
    if (rules.kind === 'nomans') {
      this.floor ??= new SafeFloorView(this.scene, this.reduceMotion);
      this.floor.sync(rules, tick);
    } else if (rules.kind === 'tlc') {
      this.items ??= new ItemsView(this.scene, this.hands);
      this.items.sync(rules, moveProp);
    }
  }

  /** Adds what the player must see to the camera's wish list: items, and the floor's edge once it moves. */
  frame(
    rules: MatchRules,
    wanted: FrameSubjects,
    fighters: readonly Pick<FighterState, 'x' | 'z' | 'facingX' | 'facingZ' | 'action'>[],
  ): void {
    const add = (x: number, z: number): void =>
      wanted.addPoint(worldToSceneX(x), 0, worldToSceneZ(z));
    if (rules.kind === 'lastman') {
      for (const { x, z, facingX, facingZ, action } of fighters) {
        if (action !== 'ko') continue;
        const share = FLAT_BODY_LENGTH / DIRECTION_SCALE;
        add(x - facingX * share, z - facingZ * share);
      }
    } else if (rules.kind === 'tlc') {
      for (const { x, z } of rules.items) {
        add(x - ITEM_REACH, z + ITEM_REACH);
        add(x + ITEM_REACH, z + ITEM_REACH);
        add(x, z - ITEM_REACH);
      }
    } else if (rules.kind === 'nomans' && (rules.warning !== null || rules.step > 0)) {
      const rect = rules.warning ?? rules.safe;
      add(rect.minX, rect.minZ);
      add(rect.maxX, rect.minZ);
      add(rect.minX, rect.maxZ);
      add(rect.maxX, rect.maxZ);
    }
  }

  /** Releases whatever was built. */
  dispose(): void {
    this.items?.dispose();
    this.floor?.dispose();
  }
}
