/**
 * Extra dressing around the rally stage: a backdrop wall, side drapes and a scalloped valance, a
 * lighting truss with soft spotlight beams, and balloon clusters on the speaker poles. Generated in
 * code and baked with the rest of the arena; the palette stays purple, teal, magenta and marigold.
 */

import * as THREE from 'three';
import {
  MAGENTA,
  MARIGOLD,
  POST_COLOR,
  PURPLE,
  place,
  SPHERE_SEGMENTS,
  TEAL,
  type ToonMaker,
} from './arenaProps';

const HALF = 0.5;

const WALL_COLOR = 0x3d1f6e;
const WALL_WIDTH = 14.4;
const WALL_HEIGHT = 5.2;
const WALL_DEPTH = 0.2;
const WALL_Z = -7;

const DRAPE_FOLDS = 6;
const DRAPE_FOLD_WIDTH = 0.34;
const DRAPE_HEIGHT = 4.8;
const DRAPE_INNER_X = 5;
const DRAPE_Z = -6.75;
const DRAPE_SEGMENTS = 8;
const DRAPE_FOOT_Y = 1;
/** Hem flare of a drape fold, as a share of its top radius. */
const DRAPE_FLARE = 1.5;

const VALANCE_SCALLOPS = 16;
const VALANCE_RADIUS = 0.42;
const VALANCE_Y = 5.3;
/** Dim colours, because the valance sits behind the HUD meters. */
const VALANCE_COLORS: readonly number[] = [0x4b2484, 0x6a2277];
const VALANCE_Z = -6.65;
const VALANCE_FLATTEN: readonly [number, number, number] = [1, 0.62, 0.34];

const TRUSS_Y = 5.05;
const TRUSS_Z = -3.9;
const TRUSS_WIDTH = 14.8;
const TRUSS_THICKNESS = 0.12;
const LAMP_XS: readonly number[] = [-5.2, -1.8, 1.8, 5.2];
const LAMP_RADIUS = 0.17;
const LAMP_LENGTH = 0.32;
const LAMP_DROP = 0.24;
const BEAM_COLOR = 0xffe7b0;
const BEAM_OPACITY = 0.09;
const BEAM_LENGTH = 4.8;
const BEAM_TOP_RADIUS = 0.14;
const BEAM_BOTTOM_RADIUS = 1.35;
const BEAM_SEGMENTS = 14;
/** How far a beam leans in toward the middle of the mat, in radians per unit of lamp x. */
const BEAM_LEAN_PER_X = 0.055;
const BEAM_FORWARD_TILT = 0.48;

const BALLOON_COLORS: readonly number[] = [MAGENTA, TEAL, MARIGOLD, PURPLE];
const BALLOON_RADIUS = 0.26;
const BALLOON_POST_X = 9.4;
const BALLOON_POST_Y = 2.5;
const BALLOON_POST_Z = -4.6;
const BALLOON_POST_RADIUS = 0.04;
/** Offsets of the balloons in a cluster from the post top, in scene units. */
const BALLOON_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0.42, 0],
  [0.42, 0.18, 0.05],
  [-0.42, 0.22, -0.05],
  [0.2, 0.74, -0.1],
  [-0.24, 0.72, 0.1],
];
const BALLOON_STRETCH = 1.16;

/** Adds the backdrop wall behind the banner. */
function addBackdrop(group: THREE.Group, toon: ToonMaker): void {
  place(
    group,
    new THREE.BoxGeometry(WALL_WIDTH, WALL_HEIGHT, WALL_DEPTH),
    toon(WALL_COLOR),
    0,
    WALL_HEIGHT * HALF,
    WALL_Z,
  );
}

/** Adds a folded drape on each side of the banner and a scalloped valance over it. */
function addDrapes(group: THREE.Group, toon: ToonMaker): void {
  const fold = new THREE.CylinderGeometry(
    DRAPE_FOLD_WIDTH * HALF,
    DRAPE_FOLD_WIDTH * HALF * DRAPE_FLARE,
    DRAPE_HEIGHT,
    DRAPE_SEGMENTS,
  );
  const material = toon(MAGENTA);
  for (const side of [1, -1]) {
    for (let i = 0; i < DRAPE_FOLDS; i++) {
      place(
        group,
        fold,
        material,
        side * (DRAPE_INNER_X + i * DRAPE_FOLD_WIDTH),
        DRAPE_FOOT_Y + DRAPE_HEIGHT * HALF - DRAPE_FOOT_Y * HALF,
        DRAPE_Z,
      );
    }
  }
  const scallop = new THREE.SphereGeometry(VALANCE_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS);
  const colors = VALANCE_COLORS.map((color) => toon(color));
  const step = WALL_WIDTH / VALANCE_SCALLOPS;
  for (let i = 0; i < VALANCE_SCALLOPS; i++) {
    const mesh = place(
      group,
      scallop,
      colors[i % colors.length] ?? material,
      (i + HALF) * step - WALL_WIDTH * HALF,
      VALANCE_Y,
      VALANCE_Z,
    );
    mesh.scale.set(...VALANCE_FLATTEN);
  }
}

/** Adds the truss with its lamps and soft see-through beams falling toward the mat. */
function addLighting(group: THREE.Group, toon: ToonMaker): void {
  place(
    group,
    new THREE.BoxGeometry(TRUSS_WIDTH, TRUSS_THICKNESS, TRUSS_THICKNESS),
    toon(POST_COLOR),
    0,
    TRUSS_Y,
    TRUSS_Z,
  );
  const beam = new THREE.MeshBasicMaterial({
    color: BEAM_COLOR,
    transparent: true,
    opacity: BEAM_OPACITY,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const lampMaterial = toon(POST_COLOR);
  for (const x of LAMP_XS) {
    place(
      group,
      new THREE.CylinderGeometry(LAMP_RADIUS, LAMP_RADIUS, LAMP_LENGTH),
      lampMaterial,
      x,
      TRUSS_Y - LAMP_DROP,
      TRUSS_Z,
    );
    const lean = -x * BEAM_LEAN_PER_X;
    const cone = place(
      group,
      new THREE.CylinderGeometry(
        BEAM_TOP_RADIUS,
        BEAM_BOTTOM_RADIUS,
        BEAM_LENGTH,
        BEAM_SEGMENTS,
        1,
        true,
      ),
      beam,
      x + Math.sin(lean) * BEAM_LENGTH * HALF * -1,
      TRUSS_Y - LAMP_DROP - Math.cos(lean) * BEAM_LENGTH * HALF,
      TRUSS_Z + Math.sin(BEAM_FORWARD_TILT) * BEAM_LENGTH * HALF,
    );
    cone.rotation.set(-BEAM_FORWARD_TILT, 0, lean);
  }
}

/** Adds a bunch of balloons on a thin post at each side of the crowd, clear of the HUD. */
function addBalloons(group: THREE.Group, toon: ToonMaker): void {
  const geometry = new THREE.SphereGeometry(BALLOON_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS);
  const materials = BALLOON_COLORS.map((color) => toon(color));
  const post = toon(POST_COLOR);
  for (const side of [1, -1]) {
    place(
      group,
      new THREE.CylinderGeometry(BALLOON_POST_RADIUS, BALLOON_POST_RADIUS, BALLOON_POST_Y),
      post,
      side * BALLOON_POST_X,
      BALLOON_POST_Y * HALF,
      BALLOON_POST_Z,
    );
    BALLOON_SPOTS.forEach(([x, y, z], index) => {
      const balloon = place(
        group,
        geometry,
        materials[index % materials.length] ?? toon(MAGENTA),
        side * BALLOON_POST_X + x,
        BALLOON_POST_Y + y,
        BALLOON_POST_Z + z,
      );
      balloon.scale.y = BALLOON_STRETCH;
    });
  }
}

/** Adds all the stage dressing. */
export function addStageDressing(group: THREE.Group, toon: ToonMaker): void {
  addBackdrop(group, toon);
  addDrapes(group, toon);
  addLighting(group, toon);
  addBalloons(group, toon);
}
