/**
 * The cheering rally crowd: three instanced meshes (bodies, heads, raised arms), so hundreds of
 * faceless people cost three draw calls. A slow wave runs along the rows and big moments make
 * everyone jump, with the hop itself a pure function. Under reduced motion the crowd holds still.
 */

import * as THREE from 'three';
import { type CanopyStyle, CrowdCanopy } from './crowdCanopy';
import type { SurfaceFinish } from './materials';
import { crowdSeatsShown } from './quality';

/** Excitement of a crowd at rest. */
export const RESTING_CROWD = 0;
/** Excitement right after the biggest moment. */
export const CHEER_MAX = 1;

const ROWS = 3;
/** Seats per row. */
const PER_ROW = 54;
/** Everyone in the classic crowd. */
export const CROWD_SEATS = ROWS * PER_ROW;
const FRONT_Z = -3.5;
const ROW_DEPTH = 0.42;
const START_X = -13.9;
const STEP_X = 0.52;
const BODY_RADIUS = 0.2;
const BODY_LENGTH = 0.3;
const BODY_Y = 0.36;
const HEAD_RADIUS = 0.14;
const HEAD_Y = 0.76;
const ARM_RADIUS = 0.05;
const ARM_LENGTH = 0.42;
/** Where a raised arm leaves the body, above the seat. */
const ARM_BASE_Y = 0.56;
const ARM_SPREAD = 0.22;
/** Prime steps that scatter the crowd without a random generator. */
const JITTER_PRIME = 37;
const JITTER_BUCKETS = 11;
const JITTER_RANGE = 0.22;
const HALF = 0.5;
/** Seven shirts against six skin tones: the lengths share no factor, so every pairing occurs. */
const SHIRTS: readonly number[] = [
  0x3d2f5c, 0x2b4f5e, 0x5c2f55, 0x6a5330, 0x332a4a, 0x7a3a4a, 0x4a3f6b,
];
/** A wide, natural range of skin tones, out of order so neighbours do not form a gradient. */
const SKIN_TONES: readonly number[] = [0x8a5f43, 0xd3a988, 0x4f3324, 0xbd8d68, 0x6e4c3a, 0xa3744f];
const FALLBACK_COLOR = 0x35244a;
const GOLDEN_RATIO = 1.618033988749895;
/** Holds the crowd a little below full brightness, so the fighters stand out from it. */
const INSTANCE_TINT = 0xb4b4b4;
const LOW_POLY_RADIAL = 7;
const LOW_POLY_CAP = 2;
const LOW_POLY_SPHERE = 8;
const LOW_POLY_SPHERE_ROWS = 6;
/** The coarser shapes of a big crowd, about half the triangles per person. */
const LOWER_POLY_RADIAL = 5;
const LOWER_POLY_CAP = 1;
const LOWER_POLY_SPHERE = 6;
const LOWER_POLY_SPHERE_ROWS = 4;

const WAVE_PHASE_PER_TICK = 0.09;
const WAVE_PHASE_PER_SEAT = 0.34;
const ROW_PHASE = 1.1;
const REST_HOP = 0.035;
const CHEER_HOP = 0.28;
const CHEER_PHASE_PER_TICK = 0.42;
const CHEER_SEAT_SCATTER = 2.399;
/** Share of the cheer left after one tick. */
const CHEER_KEEP_PER_TICK = 0.985;
const CHEER_FLOOR = 0.004;

/** Where a crowd sits and what it wears. */
export interface CrowdLayout {
  rows: number;
  perRow: number;
  frontZ: number;
  rowDepth: number;
  /** Height of the front row's seats above the floor, in scene units. */
  baseY: number;
  /** How much higher each row sits than the one in front, in scene units. */
  rowRise: number;
  startX: number;
  stepX: number;
  shirts: readonly number[];
  /** True uses the coarser shapes, for crowds much bigger than the classic one. */
  lowDetail: boolean;
  /** Extra seats down both sides of the floor, if any. */
  wings?: CrowdWings;
  /** Umbrellas over the main stand, if any. */
  canopy?: CanopyStyle;
}

/** Stands down the left and right of the floor, seated alternately; rows run front to back. */
export interface CrowdWings {
  /** Everyone in both wings together. */
  seats: number;
  /** Seats in one row of one side. */
  perRow: number;
  /** Distance of the front row from the arena's middle line, in scene units. */
  nearX: number;
  rowDepth: number;
  rowRise: number;
  /** z of the first seat in a row, nearest the back of the arena. */
  startZ: number;
  stepZ: number;
}

/** The classic rally crowd. */
export const DEFAULT_CROWD: CrowdLayout = {
  rows: ROWS,
  perRow: PER_ROW,
  frontZ: FRONT_Z,
  rowDepth: ROW_DEPTH,
  baseY: 0,
  rowRise: 0,
  startX: START_X,
  stepX: STEP_X,
  shirts: SHIRTS,
  lowDetail: true,
};

/** Numbers in one instance matrix, and in each of its columns. */
const MATRIX_ITEMS = 16;
const MATRIX_ROW = 4;

/** Height of one seat's occupant above their seat, in scene units; zero under reduced motion. */
export function crowdHop(
  seat: number,
  clock: number,
  cheer: number,
  reduced: boolean,
  perRow = PER_ROW,
): number {
  if (reduced) return 0;
  const row = Math.trunc(seat / perRow);
  const wave = Math.sin(clock * WAVE_PHASE_PER_TICK - seat * WAVE_PHASE_PER_SEAT - row * ROW_PHASE);
  const jump = Math.abs(Math.sin(clock * CHEER_PHASE_PER_TICK + seat * CHEER_SEAT_SCATTER));
  return Math.max(0, wave) * REST_HOP + jump * cheer * CHEER_HOP;
}

/** Fades excitement over elapsed ticks, reaching rest for good below a small floor. */
export function decayCheer(cheer: number, elapsedTicks: number): number {
  const faded = cheer * CHEER_KEEP_PER_TICK ** elapsedTicks;
  return faded < CHEER_FLOOR ? RESTING_CROWD : faded;
}

/**
 * The order to fill seats in, so that the first part of it, however long, is spread evenly over every
 * stand: seats sorted by the fractional part of their number times the golden ratio. Unlike a pattern
 * that follows the binary digits, this has no bias between odd and even seats, and so none between
 * the side stands, which take alternate seats.
 */
export function crowdFillOrder(seats: number): number[] {
  const place = (seat: number): number => (seat * GOLDEN_RATIO) % 1;
  return Array.from({ length: seats }, (_, seat) => seat).sort((a, b) => place(a) - place(b));
}

/** Colours of one seat's occupant; a skin tone never decides the shirt, or the other way round. */
export function crowdLook(seat: number, shirts = SHIRTS): { shirt: number; skin: number } {
  return {
    shirt: shirts[seat % shirts.length] ?? FALLBACK_COLOR,
    skin: SKIN_TONES[seat % SKIN_TONES.length] ?? FALLBACK_COLOR,
  };
}

/** Seat position of one occupant. */
export interface Seat {
  x: number;
  y: number;
  z: number;
}

/** Works out where a seat of a side wing is; even seats go on one side and odd on the other. */
function wingSeatAt(index: number, wings: CrowdWings, baseY: number, jitter: number): Seat {
  const side = index % 2 === 0 ? -1 : 1;
  const sideIndex = Math.trunc(index / 2);
  const row = Math.trunc(sideIndex / wings.perRow);
  return {
    x: side * (wings.nearX + row * wings.rowDepth) + jitter,
    y: baseY + row * wings.rowRise,
    z: wings.startZ + (sideIndex % wings.perRow) * wings.stepZ + (row % 2) * wings.stepZ * HALF,
  };
}

/** Works out where a seat is; the same seat always lands in the same place. */
export function seatAt(index: number, layout: CrowdLayout = DEFAULT_CROWD): Seat {
  const row = Math.trunc(index / layout.perRow);
  const jitter = (((index * JITTER_PRIME) % JITTER_BUCKETS) / JITTER_BUCKETS - HALF) * JITTER_RANGE;
  const mainSeats = layout.rows * layout.perRow;
  if (layout.wings !== undefined && index >= mainSeats) {
    return wingSeatAt(index - mainSeats, layout.wings, layout.baseY, jitter);
  }
  return {
    x: layout.startX + (index % layout.perRow) * layout.stepX + row * layout.stepX * HALF + jitter,
    y: layout.baseY + row * layout.rowRise + jitter,
    z: layout.frontZ - row * layout.rowDepth,
  };
}

/** Builds a surface for instance colours. */
type CrowdSurface = (color: number, finish: SurfaceFinish) => THREE.MeshStandardMaterial;

/** A built crowd in a scene. */
export class Crowd {
  readonly group = new THREE.Group();
  private readonly bodies: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly arms: THREE.InstancedMesh;
  /** Seat of each instance, in fill order. */
  private readonly seats: Seat[] = [];
  private readonly seatNumbers: number[];
  private seatsShown: number;
  private readonly canopy: CrowdCanopy | null;
  private readonly mainSeats: number;
  private readonly layout: CrowdLayout;
  private readonly seatCount: number;
  private clock = 0;
  private cheer = RESTING_CROWD;
  private drawnStill = false;

  constructor(surface: CrowdSurface, layout: CrowdLayout = DEFAULT_CROWD, density = 1) {
    this.layout = layout;
    this.mainSeats = layout.rows * layout.perRow;
    this.seatCount = this.mainSeats + (layout.wings?.seats ?? 0);
    this.seatNumbers = crowdFillOrder(this.seatCount);
    this.seatsShown = crowdSeatsShown(this.seatCount, density);
    const cap = layout.lowDetail ? LOWER_POLY_CAP : LOW_POLY_CAP;
    const radial = layout.lowDetail ? LOWER_POLY_RADIAL : LOW_POLY_RADIAL;
    this.bodies = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(BODY_RADIUS, BODY_LENGTH, cap, radial),
      surface(INSTANCE_TINT, 'rubber'),
      this.seatCount,
    );
    this.heads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(
        HEAD_RADIUS,
        layout.lowDetail ? LOWER_POLY_SPHERE : LOW_POLY_SPHERE,
        layout.lowDetail ? LOWER_POLY_SPHERE_ROWS : LOW_POLY_SPHERE_ROWS,
      ),
      surface(INSTANCE_TINT, 'rubber'),
      this.seatCount,
    );
    this.arms = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(ARM_RADIUS, ARM_LENGTH, cap, radial),
      surface(INSTANCE_TINT, 'rubber'),
      this.seatCount,
    );
    const color = new THREE.Color();
    for (let i = 0; i < this.seatCount; i++) {
      const seat = this.seatNumbers[i] ?? i;
      this.seats.push(seatAt(seat, layout));
      const look = crowdLook(seat, layout.shirts);
      color.setHex(look.shirt);
      this.bodies.setColorAt(i, color);
      this.arms.setColorAt(i, color);
      this.heads.setColorAt(i, color.setHex(look.skin));
    }
    for (const mesh of [this.bodies, this.heads, this.arms]) {
      mesh.frustumCulled = false;
      mesh.count = this.seatsShown;
    }
    this.group.add(this.bodies, this.heads, this.arms);
    this.canopy = this.buildCanopy(surface);
    this.place(false);
  }

  /** Fills a share of the seats, from a tier; the seats already filled stay put. */
  setDensity(density: number): void {
    this.seatsShown = crowdSeatsShown(this.seatCount, density);
    for (const mesh of [this.bodies, this.heads, this.arms]) mesh.count = this.seatsShown;
    this.canopy?.setShown(this.canopiesShown());
    this.drawnStill = false;
  }

  /** Builds the umbrellas, one per main-stand seat in fill order, if the layout has any. */
  private buildCanopy(surface: CrowdSurface): CrowdCanopy | null {
    if (this.layout.canopy === undefined) return null;
    const seats = this.seatNumbers.flatMap((number, index) => {
      const seat = this.seats[index];
      return seat !== undefined && number < this.mainSeats ? [{ number, ...seat }] : [];
    });
    const canopy = new CrowdCanopy(surface, this.layout.canopy, seats);
    this.group.add(canopy.domes, canopy.stalks);
    canopy.setShown(this.canopiesShown());
    return canopy;
  }

  /** How many of the filled seats have an umbrella: those on the main stand. */
  private canopiesShown(): number {
    let count = 0;
    for (let i = 0; i < this.seatsShown; i++) {
      if ((this.seatNumbers[i] ?? this.mainSeats) < this.mainSeats) count += 1;
    }
    return count;
  }

  /** Makes the crowd jump; amount is 0 to 1, and a smaller moment never calms a bigger one. */
  roar(amount: number): void {
    this.cheer = Math.min(CHEER_MAX, Math.max(this.cheer, amount));
  }

  /** Advances the wave and the fading cheer by the ticks since the last frame. */
  update(elapsedTicks: number, reduced: boolean): void {
    if (reduced && this.drawnStill) return;
    this.clock += elapsedTicks;
    this.cheer = decayCheer(this.cheer, elapsedTicks);
    this.place(reduced);
    this.drawnStill = reduced;
  }

  /** Moves every occupant to this moment's height; arms grow out of the bodies with the cheer. */
  private place(reduced: boolean): void {
    const armScale = reduced ? 0 : this.cheer;
    this.arms.visible = armScale > 0;
    const armReach = (ARM_LENGTH * HALF + ARM_RADIUS) * armScale;
    const bodies = this.bodies.instanceMatrix.array;
    const heads = this.heads.instanceMatrix.array;
    const arms = this.arms.instanceMatrix.array;
    for (let i = 0; i < this.seatsShown; i++) {
      const seat = this.seats[i];
      const number = this.seatNumbers[i];
      if (seat === undefined || number === undefined) continue;
      const y = seat.y + crowdHop(number, this.clock, this.cheer, reduced, this.layout.perRow);
      writeSeatTransform(bodies, i, 1, seat.x, y + BODY_Y, seat.z);
      writeSeatTransform(heads, i, 1, seat.x, y + HEAD_Y, seat.z);
      const side = number % 2 === 0 ? 1 : -1;
      const armX = seat.x + side * ARM_SPREAD;
      writeSeatTransform(arms, i, armScale, armX, y + ARM_BASE_Y + armReach, seat.z);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.arms.instanceMatrix.needsUpdate = true;
  }
}

/** Writes one instance's scale and position straight into its matrix array, which allocates nothing. */
function writeSeatTransform(
  array: THREE.TypedArray,
  seat: number,
  scale: number,
  x: number,
  y: number,
  z: number,
): void {
  const start = seat * MATRIX_ITEMS;
  array.fill(0, start, start + MATRIX_ITEMS);
  array[start] = scale;
  array[start + MATRIX_ROW * 1 + 1] = scale;
  array[start + MATRIX_ROW * 2 + 2] = scale;
  array[start + MATRIX_ROW * 3] = x;
  array[start + MATRIX_ROW * 3 + 1] = y;
  array[start + MATRIX_ROW * 3 + 2] = z;
  array[start + MATRIX_ROW * 3 + 3] = 1;
}
