/**
 * Draws TLC's props: chairs, ladders and tables on the floor, and whatever a fighter carries. A fixed
 * pool is built once and only shown or hidden, so a long match allocates nothing after its first frame.
 * A carried prop rides in the fist joint and turns none of the fighter's other joints, so it cannot
 * bend a pose. Every prop is plain and blank: no words, symbols or flags.
 */

import * as THREE from 'three';
import type { FloorItem, FloorItemKind, HeldItemKind, TlcRules } from '../core/modes/modeTypes';
import { ITEM_FLOOR_CAP } from '../core/modes/tlc';
import { buildChair } from './handProps';
import { disposeTree, overlayMaterial } from './materials';
import { boxOf, capsuleOf, createMaterials, PartBuilder, type RigMaterials } from './rigParts';
import { worldToSceneX, worldToSceneZ } from './viewMath';
import { drawWithFigures, tagAsFighter } from './xray';

const HALF = 0.5;
const SIDES = [0, 1] as const;

const RAIL_COLOR = 0xc2c6cf;
const RUNG_COLOR = 0x8e93a3;
const LADDER_LENGTH = 1.9;
const LADDER_WIDTH = 0.42;
const RAIL_RADIUS = 0.04;
const RUNGS = 5;
const RUNG_RADIUS = 0.025;

const TABLE_TOP_COLOR = 0xa8743f;
const TABLE_LEG_COLOR = 0x5f3a20;
const TABLE_WIDTH = 1.5;
const TABLE_DEPTH = 0.86;
const TABLE_HEIGHT = 0.72;
const TABLE_THICK = 0.08;
const TABLE_LEG = 0.09;
const TABLE_LEG_INSET = 0.88;

/** From the fist joint down to the feet of a chair standing as buildChair makes it. */
const CHAIR_STANDING_Y = 1.16;
/** Each item lies at a different turn per id, so a floor of them does not look stamped. */
const ITEM_TURN_PER_ID = 1.7;
const LADDER_LIE_Y = 0.06;
const HELD_CHAIR_SCALE = 0.85;
const HELD_LADDER_SCALE = 0.85;
/** A carried prop is held up and out from the fist, clear of the floor and the big heads. */
const HELD_TILT = -1.9;
/** A chair is gripped a little down its back, which lifts it clear of the floor for a short fighter. */
const HELD_CHAIR_LIFT = 0.06;

const PICKUP_RING_COLOR = 0xffd23e;
const TABLE_RING_COLOR = 0xff5a4a;
const RING_INNER = 0.62;
const RING_OUTER = 0.72;
const LADDER_RING_INNER = 0.94;
const LADDER_RING_OUTER = 1.04;
const TABLE_RING_INNER = 0.92;
const TABLE_RING_OUTER = 1.0;
const RING_SEGMENTS = 28;
const RING_Y = 0.05;
const RING_OPACITY = 0.9;
const RING_ORDER = 4;

/** Builds a plain ladder that extends from the fist along the forearm (local -y). */
function buildLadder(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder('hard');
  for (const side of [1, -1]) {
    part.solid(capsuleOf(RAIL_RADIUS, LADDER_LENGTH), RAIL_COLOR, {
      position: [side * LADDER_WIDTH * HALF, -LADDER_LENGTH * HALF, 0],
      finish: 'metal',
    });
  }
  for (let i = 0; i < RUNGS; i++) {
    part.lit(new THREE.CylinderGeometry(RUNG_RADIUS, RUNG_RADIUS, LADDER_WIDTH), RUNG_COLOR, {
      position: [0, -((i + HALF) / RUNGS) * LADDER_LENGTH, 0],
      rotation: [0, 0, Math.PI * HALF],
      finish: 'metal',
    });
  }
  return part.build(materials);
}

/** Builds a plain folding table standing on the floor. */
function buildTable(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder('hard');
  part.solid(boxOf(TABLE_WIDTH, TABLE_THICK, TABLE_DEPTH), TABLE_TOP_COLOR, {
    position: [0, TABLE_HEIGHT, 0],
  });
  const legX = TABLE_WIDTH * HALF * TABLE_LEG_INSET;
  const legZ = TABLE_DEPTH * HALF * TABLE_LEG_INSET;
  for (const sideX of [1, -1]) {
    for (const sideZ of [1, -1]) {
      part.solid(boxOf(TABLE_LEG, TABLE_HEIGHT, TABLE_LEG), TABLE_LEG_COLOR, {
        position: [sideX * legX, TABLE_HEIGHT * HALF, sideZ * legZ],
      });
    }
  }
  return part.build(materials);
}

/** A flat bright ring on the floor, so an item reads at a glance on any arena floor. */
function floorRing(color: number, inner: number, outer: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, RING_SEGMENTS),
    overlayMaterial({
      color,
      transparent: true,
      opacity: RING_OPACITY,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI * HALF;
  ring.position.y = RING_Y;
  ring.renderOrder = RING_ORDER;
  return ring;
}

/** One prop lying on the floor, in a group placed at its spot. */
function buildFloorProp(kind: FloorItemKind, materials: RigMaterials): THREE.Group {
  const holder = new THREE.Group();
  if (kind === 'table') {
    holder.add(
      buildTable(materials),
      floorRing(TABLE_RING_COLOR, TABLE_RING_INNER, TABLE_RING_OUTER),
    );
  } else if (kind === 'chair') {
    const chair = buildChair(materials);
    chair.position.y = CHAIR_STANDING_Y;
    holder.add(chair, floorRing(PICKUP_RING_COLOR, RING_INNER, RING_OUTER));
  } else {
    const ladder = buildLadder(materials);
    ladder.rotation.x = Math.PI * HALF;
    ladder.position.set(0, LADDER_LIE_Y, LADDER_LENGTH * HALF);
    holder.add(ladder, floorRing(PICKUP_RING_COLOR, LADDER_RING_INNER, LADDER_RING_OUTER));
  }
  holder.visible = false;
  return holder;
}

/** Materials for props in a hand, tagged as part of the fighter. */
function carriedMaterials(): RigMaterials {
  const materials = createMaterials();
  for (const material of [materials.body, materials.cloth, materials.features]) {
    tagAsFighter(material);
  }
  return materials;
}

/** A carried prop in a fist. */
function buildHeldProp(kind: HeldItemKind, materials: RigMaterials): THREE.Group {
  const prop = kind === 'chair' ? buildChair(materials) : buildLadder(materials);
  prop.scale.setScalar(kind === 'chair' ? HELD_CHAIR_SCALE : HELD_LADDER_SCALE);
  prop.rotation.z = HELD_TILT;
  if (kind === 'chair') prop.position.y = HELD_CHAIR_LIFT;
  prop.visible = false;
  drawWithFigures(prop);
  return prop;
}

/** The two carried props of one fighter. */
type HeldProps = Readonly<Record<HeldItemKind, THREE.Group>>;

/** Owns every prop of a TLC match. */
export class ItemsView {
  private readonly materials = createMaterials();
  /** A carried prop counts as the fighter, so it never takes a silhouette's tint. */
  private readonly heldMaterials = carriedMaterials();
  private readonly group = new THREE.Group();
  private readonly floor: Readonly<Record<FloorItemKind, THREE.Group[]>>;
  private readonly held: readonly [HeldProps, HeldProps];

  constructor(scene: THREE.Scene, hands: readonly [THREE.Group, THREE.Group]) {
    const pool = (kind: FloorItemKind): THREE.Group[] =>
      Array.from({ length: ITEM_FLOOR_CAP }, () => {
        const prop = buildFloorProp(kind, this.materials);
        this.group.add(prop);
        return prop;
      });
    this.floor = { chair: pool('chair'), ladder: pool('ladder'), table: pool('table') };
    const carried = (hand: THREE.Group): HeldProps => {
      const props = {
        chair: buildHeldProp('chair', this.heldMaterials),
        ladder: buildHeldProp('ladder', this.heldMaterials),
      };
      hand.add(props.chair, props.ladder);
      return props;
    };
    this.held = [carried(hands[0]), carried(hands[1])];
    scene.add(this.group);
  }

  /** Shows the floor and the hands as the rules have them; a move's own prop takes the hand over. */
  sync(rules: TlcRules, moveProp: readonly [boolean, boolean]): void {
    this.syncFloor(rules.items);
    for (const side of SIDES) {
      const kind = rules.held[side]?.kind ?? null;
      const props = this.held[side];
      props.chair.visible = kind === 'chair' && !moveProp[side];
      props.ladder.visible = kind === 'ladder' && !moveProp[side];
    }
  }

  /** Releases geometry and materials. */
  dispose(): void {
    for (const props of this.held) {
      for (const prop of [props.chair, props.ladder]) {
        prop.removeFromParent();
        disposeTree(prop);
      }
    }
    disposeTree(this.group);
    this.group.removeFromParent();
  }

  /** Puts the next free prop of each kind on each item and hides the rest. */
  private syncFloor(items: readonly FloorItem[]): void {
    for (const props of Object.values(this.floor)) {
      for (const prop of props) prop.visible = false;
    }
    const used: Record<FloorItemKind, number> = { chair: 0, ladder: 0, table: 0 };
    for (const item of items) {
      const prop = this.floor[item.kind][used[item.kind]];
      used[item.kind] += 1;
      if (prop === undefined) continue;
      prop.visible = true;
      prop.position.set(worldToSceneX(item.x), 0, worldToSceneZ(item.z));
      prop.rotation.y = item.id * ITEM_TURN_PER_ID;
    }
  }
}
