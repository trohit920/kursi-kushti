/**
 * Set dressing around the arena: loudspeakers, striped tents, bunting, bulbs, a faceless crowd
 * and distant hills, plus the small shared helpers and palette the arena is built with.
 * Colours are purple, teal, magenta and marigold only; there are no flags or symbols.
 */

import * as THREE from 'three';

export const PURPLE = 0x5b2a9d;
export const TEAL = 0x19a7a0;
export const MAGENTA = 0xd6287f;
export const MARIGOLD = 0xffbe2e;
export const POST_COLOR = 0x35244a;
export const SPHERE_SEGMENTS = 12;
/** Leaves a material's colour map or instance colours untinted. */
export const NO_TINT = 0xffffff;
const BUNTING_COLORS: readonly number[] = [PURPLE, TEAL, MAGENTA, MARIGOLD];
const SPEAKER_POLE_X = 7.4;
const SPEAKER_POLE_Z = -4;
const SPEAKER_POLE_HEIGHT = 4.5;
const SPEAKER_POLE_RADIUS = 0.08;
const HORN_COLOR = 0xe3a52c;
const HORN_THROAT_COLOR = 0x241a30;
/** Radius of the dark throat disc, as a share of the mouth radius. */
const HORN_THROAT_SHARE = 0.62;
const HORN_LENGTH = 0.9;
const HORN_MOUTH_RADIUS = 0.42;
const HORN_SEGMENTS = 16;
const HORN_HEIGHTS: readonly number[] = [4.2, 3.45];
const HORN_INWARD_TURN = 0.6;
const HORN_DOWN_TILT = 0.18;
const TENT_X = 12.6;
const TENT_Z = -6.5;
const TENT_RADIUS = 3.6;
const TENT_CONE_HEIGHT = 1.7;
const TENT_EAVE_Y = 3.1;
const TENT_VALANCE_HEIGHT = 0.42;
const TENT_POST_RADIUS = 0.07;
const TENT_POST_INSET = 0.92;
const TENT_POST_ANGLES: readonly number[] = [0.785, 2.356, 3.927, 5.498];
const TENT_RADIAL_SEGMENTS = 24;
const TENT_STRIPE_COUNT = 12;
const TENT_TEXTURE_WIDTH = 512;
const TENT_TEXTURE_HEIGHT = 8;
const TENT_STRIPE_COLORS: readonly string[] = ['#5b2a9d', '#ffbe2e'];
const BUNTING_STRINGS: ReadonlyArray<{
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  sag: number;
  flags: number;
}> = [
  { from: [-7.4, 4.5, -4], to: [7.4, 4.5, -4], sag: 0.7, flags: 26 },
  { from: [-7.4, 4.5, -4], to: [-16, 3.8, -6], sag: 0.5, flags: 14 },
  { from: [7.4, 4.5, -4], to: [16, 3.8, -6], sag: 0.5, flags: 14 },
];
const ROPE_COLOR = 0x241a30;
const ROPE_RADIUS = 0.016;
const ROPE_SEGMENTS = 40;
const ROPE_RADIAL_SEGMENTS = 5;
const FLAG_RADIUS = 0.17;
const FLAG_HEIGHT = 0.34;
const FLAG_THICKNESS = 0.05;
const FLAG_RADIAL_SEGMENTS = 3;
const BULB_COLOR = 0xfff2b5;
const BULB_RADIUS = 0.055;
const BULB_COUNT = 22;
const BULB_FROM: readonly [number, number, number] = [-6.5, 3.75, -6.3];
const BULB_TO: readonly [number, number, number] = [6.5, 3.75, -6.3];
const BULB_SAG = 0.22;
const CROWD_Z = -3.5;
const CROWD_DEPTH_STEP = 0.42;
const CROWD_ROWS = 3;
const CROWD_PER_ROW = 62;
const CROWD_START_X = -16;
const CROWD_STEP_X = 0.52;
const CROWD_BODY_RADIUS = 0.2;
const CROWD_BODY_LENGTH = 0.3;
const CROWD_HEIGHT = 0.36;
const CROWD_HEAD_RADIUS = 0.14;
const CROWD_HEAD_Y = 0.76;
/** Prime steps that scatter the crowd without a random generator. */
const CROWD_JITTER_PRIME = 37;
const CROWD_JITTER_BUCKETS = 11;
const CROWD_JITTER_RANGE = 0.22;
const CROWD_SHIRTS: readonly number[] = [0x3d2f5c, 0x2b4f5e, 0x5c2f55, 0x6a5330, 0x332a4a];
const CROWD_SKIN: readonly number[] = [0x6e4c3a, 0x5e4132, 0x7a5540];
const CAPSULE_CAP_SEGMENTS = 4;
const CAPSULE_RADIAL_SEGMENTS = 10;
const BARRIER_Z = -2.7;
const BARRIER_HEIGHT = 0.36;
const BARRIER_THICKNESS = 0.06;
const BARRIER_WIDTH = 44;
const HILL_COLOR = 0x2e1a4d;
const HILL_Z = -20;
const HILL_RADII: readonly number[] = [4, 5.5, 3.5, 6, 4.5, 5, 3.8];
const HILL_START_X = -22;
const HILL_STEP_X = 7.5;
const HALF = 0.5;

/** Shared helper for this build: makes toon materials using one gradient. */
export type ToonMaker = (color: number, map?: THREE.Texture) => THREE.MeshToonMaterial;

/** Places a mesh at a position inside a group. */
export function place(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/** Creates a canvas of a size with a 2D context handed to the painter, as a colour texture. */
export function paintedTexture(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context !== null) paint(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Adds a pole on each side with two horn loudspeakers aimed at the arena. */
export function addLoudspeakers(group: THREE.Group, toon: ToonMaker): void {
  const hornMaterial = toon(HORN_COLOR);
  hornMaterial.side = THREE.DoubleSide;
  const throatMaterial = new THREE.MeshBasicMaterial({ color: HORN_THROAT_COLOR });
  for (const side of [1, -1]) {
    place(
      group,
      new THREE.CylinderGeometry(SPEAKER_POLE_RADIUS, SPEAKER_POLE_RADIUS, SPEAKER_POLE_HEIGHT),
      toon(POST_COLOR),
      side * SPEAKER_POLE_X,
      SPEAKER_POLE_HEIGHT * HALF,
      SPEAKER_POLE_Z,
    );
    for (const height of HORN_HEIGHTS) {
      const horn = place(
        group,
        new THREE.ConeGeometry(HORN_MOUTH_RADIUS, HORN_LENGTH, HORN_SEGMENTS, 1, true),
        hornMaterial,
        side * SPEAKER_POLE_X,
        height,
        SPEAKER_POLE_Z,
      );
      horn.rotation.set(-Math.PI * HALF + HORN_DOWN_TILT, -side * HORN_INWARD_TURN, 0, 'YXZ');
      const throat = new THREE.Mesh(
        new THREE.CircleGeometry(HORN_MOUTH_RADIUS * HORN_THROAT_SHARE, HORN_SEGMENTS),
        throatMaterial,
      );
      throat.rotation.x = Math.PI * HALF;
      horn.add(throat);
    }
  }
}

/** Paints the wrap-around stripes of a tent. */
function createTentStripes(): THREE.Texture {
  return paintedTexture(TENT_TEXTURE_WIDTH, TENT_TEXTURE_HEIGHT, (context) => {
    const stripeWidth = TENT_TEXTURE_WIDTH / TENT_STRIPE_COUNT;
    for (let i = 0; i < TENT_STRIPE_COUNT; i++) {
      context.fillStyle = TENT_STRIPE_COLORS[i % TENT_STRIPE_COLORS.length] ?? '';
      context.fillRect(i * stripeWidth, 0, stripeWidth, TENT_TEXTURE_HEIGHT);
    }
  });
}

/** Adds a striped canopy tent on each side of the stage. */
export function addTents(group: THREE.Group, toon: ToonMaker): void {
  const stripes = createTentStripes();
  const canopy = toon(NO_TINT, stripes);
  const postMaterial = toon(POST_COLOR);
  for (const side of [1, -1]) {
    const x = side * TENT_X;
    place(
      group,
      new THREE.ConeGeometry(TENT_RADIUS, TENT_CONE_HEIGHT, TENT_RADIAL_SEGMENTS),
      canopy,
      x,
      TENT_EAVE_Y + TENT_CONE_HEIGHT * HALF,
      TENT_Z,
    );
    place(
      group,
      new THREE.CylinderGeometry(
        TENT_RADIUS,
        TENT_RADIUS,
        TENT_VALANCE_HEIGHT,
        TENT_RADIAL_SEGMENTS,
        1,
        true,
      ),
      canopy,
      x,
      TENT_EAVE_Y - TENT_VALANCE_HEIGHT * HALF,
      TENT_Z,
    );
    for (const angle of TENT_POST_ANGLES) {
      const postRadius = TENT_RADIUS * TENT_POST_INSET;
      place(
        group,
        new THREE.CylinderGeometry(TENT_POST_RADIUS, TENT_POST_RADIUS, TENT_EAVE_Y),
        postMaterial,
        x + Math.cos(angle) * postRadius,
        TENT_EAVE_Y * HALF,
        TENT_Z + Math.sin(angle) * postRadius,
      );
    }
  }
}

/** Builds a sagging curve between two points. */
function saggingCurve(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  sag: number,
): THREE.QuadraticBezierCurve3 {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const middle = start.clone().lerp(end, HALF);
  middle.y -= 2 * sag;
  return new THREE.QuadraticBezierCurve3(start, middle, end);
}

/** Adds strings of triangular pennants in rotating colours. */
export function addBunting(group: THREE.Group, toon: ToonMaker): void {
  const flagMaterials = BUNTING_COLORS.map((color) => new THREE.MeshBasicMaterial({ color }));
  const flagGeometry = new THREE.ConeGeometry(FLAG_RADIUS, FLAG_HEIGHT, FLAG_RADIAL_SEGMENTS);
  const ropeMaterial = toon(ROPE_COLOR);
  for (const string of BUNTING_STRINGS) {
    const curve = saggingCurve(string.from, string.to, string.sag);
    group.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, ROPE_SEGMENTS, ROPE_RADIUS, ROPE_RADIAL_SEGMENTS),
        ropeMaterial,
      ),
    );
    for (let i = 0; i < string.flags; i++) {
      const point = curve.getPoint((i + HALF) / string.flags);
      const material = flagMaterials[i % flagMaterials.length];
      if (material === undefined) continue;
      const flag = place(
        group,
        flagGeometry,
        material,
        point.x,
        point.y - FLAG_HEIGHT * HALF,
        point.z,
      );
      flag.rotation.x = Math.PI;
      flag.scale.z = FLAG_THICKNESS;
    }
  }
}

/** Adds a string of glowing bulbs along the banner top. */
export function addBulbs(group: THREE.Group): void {
  const material = new THREE.MeshBasicMaterial({ color: BULB_COLOR });
  const geometry = new THREE.SphereGeometry(BULB_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS);
  const curve = saggingCurve(BULB_FROM, BULB_TO, BULB_SAG);
  for (let i = 0; i < BULB_COUNT; i++) {
    const point = curve.getPoint((i + HALF) / BULB_COUNT);
    place(group, geometry, material, point.x, point.y, point.z);
  }
}

/** Adds rows of faceless onlookers behind a barrier, using instancing to keep draw calls low. */
export function addCrowd(group: THREE.Group, toon: ToonMaker): void {
  const count = CROWD_ROWS * CROWD_PER_ROW;
  const bodies = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(
      CROWD_BODY_RADIUS,
      CROWD_BODY_LENGTH,
      CAPSULE_CAP_SEGMENTS,
      CAPSULE_RADIAL_SEGMENTS,
    ),
    toon(NO_TINT),
    count,
  );
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(CROWD_HEAD_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS),
    toon(NO_TINT),
    count,
  );
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const row = Math.trunc(i / CROWD_PER_ROW);
    const jitter =
      (((i * CROWD_JITTER_PRIME) % CROWD_JITTER_BUCKETS) / CROWD_JITTER_BUCKETS - HALF) *
      CROWD_JITTER_RANGE;
    const x =
      CROWD_START_X + (i % CROWD_PER_ROW) * CROWD_STEP_X + row * CROWD_STEP_X * HALF + jitter;
    const z = CROWD_Z - row * CROWD_DEPTH_STEP;
    matrix.makeTranslation(x, CROWD_HEIGHT + jitter, z);
    bodies.setMatrixAt(i, matrix);
    bodies.setColorAt(i, color.setHex(CROWD_SHIRTS[i % CROWD_SHIRTS.length] ?? POST_COLOR));
    matrix.makeTranslation(x, CROWD_HEAD_Y + jitter, z);
    heads.setMatrixAt(i, matrix);
    heads.setColorAt(i, color.setHex(CROWD_SKIN[i % CROWD_SKIN.length] ?? POST_COLOR));
  }
  group.add(bodies, heads);
  place(
    group,
    new THREE.BoxGeometry(BARRIER_WIDTH, BARRIER_THICKNESS, BARRIER_THICKNESS),
    toon(PURPLE),
    0,
    BARRIER_HEIGHT,
    BARRIER_Z,
  );
}

/** Adds dark rounded hills on the horizon. */
export function addHills(group: THREE.Group, toon: ToonMaker): void {
  const material = toon(HILL_COLOR);
  HILL_RADII.forEach((radius, index) => {
    place(
      group,
      new THREE.SphereGeometry(radius, SPHERE_SEGMENTS * 2, SPHERE_SEGMENTS),
      material,
      HILL_START_X + index * HILL_STEP_X,
      0,
      HILL_Z,
    );
  });
}
