/**
 * Hair of a fighter, one silhouette per style, in units of head radius. Hair is the strongest cue at
 * small sizes, so each style changes the outline of the head rather than only its colour. All styles
 * are generic cartoon hair; the one plain cap and the costume hood live in rigHeadwear.ts.
 */

import * as THREE from 'three';
import type { HairStyle } from '../core/types';
import {
  type GeometryBuilder,
  type PartBuilder,
  type Placement,
  RADIAL_SEGMENTS,
  SPHERE_HEIGHT_SEGMENTS,
  SPHERE_WIDTH_SEGMENTS,
} from './rigParts';

const CAP_GROWTH = 1.04;
const FULL_TURN = Math.PI * 2;
const HALF = 0.5;

/** One combed lock on the scalp: where it sits, how far it leans off straight back, and its sizes. */
interface Lock {
  yaw: number;
  pitch: number;
  lean: number;
  long: number;
  wide: number;
  thick: number;
}

const LOCK_SEAT = 1;
const BLOB_WIDTH_SEGMENTS = 12;
const BLOB_HEIGHT_SEGMENTS = 8;

/** One blob of a hairstyle, in head radii. */
interface Blob {
  size: number;
  at: readonly [number, number, number];
  stretch?: readonly [number, number, number];
}

/** Geometry builder of a low-detail sphere, since a head carries many of these. */
function lowSphereOf(radius: number): GeometryBuilder {
  return () => new THREE.SphereGeometry(radius, BLOB_WIDTH_SEGMENTS, BLOB_HEIGHT_SEGMENTS);
}

/** Geometry builder of a cap over the top of a head: the share is of the half turn it covers. */
export function capOf(radius: number, share: number): GeometryBuilder {
  return () =>
    new THREE.SphereGeometry(
      radius * CAP_GROWTH,
      SPHERE_WIDTH_SEGMENTS,
      SPHERE_HEIGHT_SEGMENTS,
      0,
      FULL_TURN,
      0,
      Math.PI * share,
    );
}

/** Adds a cap of hair tilted back on the head. */
function addCap(
  part: PartBuilder,
  radius: number,
  color: number,
  share: number,
  tilt: number,
): void {
  part.solid(capOf(radius, share), color, { rotation: [tilt, 0, 0] });
}

/** Adds blobs of hair given in head radii. */
function addBlobs(part: PartBuilder, radius: number, color: number, blobs: readonly Blob[]): void {
  for (const blob of blobs) {
    const placement: Placement = {
      position: [blob.at[0] * radius, blob.at[1] * radius, blob.at[2] * radius],
      scale: blob.stretch ?? [1, 1, 1],
    };
    part.solid(lowSphereOf(blob.size * radius), color, placement);
  }
}

/** Adds combed locks that lie along the scalp, so hair shows strands and no smooth rim. */
function addLocks(part: PartBuilder, radius: number, color: number, locks: readonly Lock[]): void {
  for (const lock of locks) {
    const normal = new THREE.Vector3(
      Math.sin(lock.yaw) * Math.cos(lock.pitch),
      Math.sin(lock.pitch),
      Math.cos(lock.yaw) * Math.cos(lock.pitch),
    );
    const along = new THREE.Vector3(
      -Math.sin(lock.yaw) * Math.sin(lock.pitch),
      Math.cos(lock.pitch),
      -Math.cos(lock.yaw) * Math.sin(lock.pitch),
    ).applyAxisAngle(normal, lock.lean);
    const across = new THREE.Vector3().crossVectors(normal, along);
    const spin = new THREE.Euler().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(across, normal, along),
    );
    part.solid(lowSphereOf(lock.thick * radius), color, {
      position: [
        normal.x * radius * LOCK_SEAT,
        normal.y * radius * LOCK_SEAT,
        normal.z * radius * LOCK_SEAT,
      ],
      rotation: [spin.x, spin.y, spin.z],
      scale: [lock.wide / lock.thick, 1, lock.long / lock.thick],
    });
  }
}

const COMMON_CAP_SHARE = 0.52;
/** A cap set further back, leaving the forehead clear for a hairline of locks. */
const HIGH_CAP_SHARE = 0.5;
const HIGH_CAP_TILT = -0.62;
const COMMON_CAP_TILT = -0.42;

const FLOPPY_BLOBS: readonly Blob[] = [
  { size: 0.44, at: [-0.3, 0.72, 0.6], stretch: [1.35, 0.8, 0.8] },
  { size: 0.3, at: [0.28, 0.82, 0.52], stretch: [1.3, 0.8, 0.8] },
  { size: 0.2, at: [-0.76, 0.34, 0.5] },
];
const RECEDING_BLOBS: readonly Blob[] = [
  { size: 0.34, at: [0.84, 0.2, -0.26], stretch: [0.8, 1.15, 1.2] },
  { size: 0.34, at: [-0.84, 0.2, -0.26], stretch: [0.8, 1.15, 1.2] },
  { size: 0.46, at: [0, 0.24, -0.76], stretch: [1.35, 1, 0.7] },
];
const SIDEBURN_BLOBS: readonly Blob[] = [
  { size: 0.16, at: [0.92, 0.02, 0.2], stretch: [0.6, 1.5, 0.8] },
  { size: 0.16, at: [-0.92, 0.02, 0.2], stretch: [0.6, 1.5, 0.8] },
];
const MANE_BLOBS: readonly Blob[] = [
  { size: 0.6, at: [0, 0.66, 0.26], stretch: [1.62, 0.86, 1.32] },
  { size: 0.56, at: [0.62, 0.34, -0.42] },
  { size: 0.56, at: [-0.62, 0.34, -0.42] },
  { size: 0.62, at: [0, 0.3, -0.82] },
  { size: 0.44, at: [0.66, -0.34, -0.56] },
  { size: 0.44, at: [-0.66, -0.34, -0.56] },
  { size: 0.46, at: [0, -0.46, -0.78] },
];

/**
 * White hair swept back from a side part. Uneven clumps along a hairline, hair down to the nape and
 * sideburns running into the beard keep it reading as hair: never a smooth cap with a clean rim.
 */
const SWEPT_CAP_SHARE = 0.46;
const SWEPT_CAP_TILT = -0.72;
const SWEPT_BLOBS: readonly Blob[] = [
  { size: 0.52, at: [0, 0.14, -0.72], stretch: [1.45, 1.08, 0.74] },
  { size: 0.19, at: [0.93, -0.08, 0.14], stretch: [0.55, 1.7, 0.85] },
  { size: 0.19, at: [-0.93, -0.08, 0.14], stretch: [0.55, 1.7, 0.85] },
];
const SWEPT_LOCKS: readonly Lock[] = [
  { yaw: -0.84, pitch: 0.76, lean: -0.5, long: 0.42, wide: 0.17, thick: 0.13 },
  { yaw: -0.46, pitch: 0.88, lean: -0.3, long: 0.46, wide: 0.19, thick: 0.15 },
  { yaw: -0.1, pitch: 0.94, lean: -0.1, long: 0.5, wide: 0.2, thick: 0.17 },
  { yaw: 0.3, pitch: 0.92, lean: 0.12, long: 0.52, wide: 0.21, thick: 0.18 },
  { yaw: 0.68, pitch: 0.82, lean: 0.3, long: 0.48, wide: 0.2, thick: 0.16 },
  { yaw: 1.08, pitch: 0.6, lean: 0.46, long: 0.42, wide: 0.17, thick: 0.13 },
];

/** Neat hair combed across from a low parting, in thin locks. */
const COMBED_LOCKS: readonly Lock[] = [
  { yaw: -0.74, pitch: 0.82, lean: -1.2, long: 0.44, wide: 0.14, thick: 0.08 },
  { yaw: -0.4, pitch: 0.7, lean: -0.9, long: 0.56, wide: 0.15, thick: 0.1 },
  { yaw: -0.02, pitch: 0.72, lean: -1, long: 0.6, wide: 0.16, thick: 0.1 },
  { yaw: 0.38, pitch: 0.72, lean: -1.1, long: 0.6, wide: 0.16, thick: 0.1 },
  { yaw: 0.8, pitch: 0.58, lean: -1.25, long: 0.52, wide: 0.15, thick: 0.09 },
  { yaw: 1.12, pitch: 0.34, lean: -1.4, long: 0.4, wide: 0.13, thick: 0.08 },
];

/** A lifted front of thick locks, combed up and back. */
const QUIFF_LOCKS: readonly Lock[] = [
  { yaw: -0.7, pitch: 0.82, lean: -0.3, long: 0.42, wide: 0.2, thick: 0.15 },
  { yaw: -0.26, pitch: 0.96, lean: -0.1, long: 0.48, wide: 0.22, thick: 0.2 },
  { yaw: 0.2, pitch: 0.98, lean: 0.08, long: 0.5, wide: 0.23, thick: 0.22 },
  { yaw: 0.66, pitch: 0.84, lean: 0.26, long: 0.44, wide: 0.2, thick: 0.16 },
];

/** A few thin locks combed across the crown of a receding hairline. */
const RECEDING_LOCKS: readonly Lock[] = [
  { yaw: 1.6, pitch: 0.92, lean: -1.2, long: 0.26, wide: 0.09, thick: 0.05 },
  { yaw: 0.56, pitch: 1.26, lean: -1.2, long: 0.28, wide: 0.09, thick: 0.05 },
  { yaw: 0, pitch: 1.24, lean: -1.2, long: 0.28, wide: 0.09, thick: 0.05 },
  { yaw: -0.56, pitch: 1.26, lean: -1.2, long: 0.28, wide: 0.09, thick: 0.05 },
  { yaw: 2.2, pitch: 1, lean: 1.2, long: 0.3, wide: 0.1, thick: 0.05 },
];

/** Thin locks falling from a centre-left parting over the top of a bob. */
const BOB_LOCKS: readonly Lock[] = [
  { yaw: -0.5, pitch: 0.92, lean: 1.1, long: 0.46, wide: 0.13, thick: 0.08 },
  { yaw: -0.08, pitch: 0.96, lean: -1, long: 0.5, wide: 0.14, thick: 0.09 },
  { yaw: 0.46, pitch: 0.82, lean: -0.9, long: 0.5, wide: 0.14, thick: 0.09 },
];

/** Short locks along the front of the hair: a jagged hairline, with no straight rim to read as a hat. */
const HAIRLINE_LOCKS: readonly Lock[] = [
  { yaw: -1.08, pitch: 0.54, lean: 2.8, long: 0.16, wide: 0.11, thick: 0.07 },
  { yaw: -0.72, pitch: 0.68, lean: 3.5, long: 0.16, wide: 0.12, thick: 0.08 },
  { yaw: -0.36, pitch: 0.62, lean: 2.8, long: 0.18, wide: 0.13, thick: 0.08 },
  { yaw: 0, pitch: 0.74, lean: 3.5, long: 0.17, wide: 0.13, thick: 0.08 },
  { yaw: 0.36, pitch: 0.62, lean: 2.8, long: 0.18, wide: 0.13, thick: 0.08 },
  { yaw: 0.72, pitch: 0.68, lean: 3.5, long: 0.16, wide: 0.12, thick: 0.08 },
  { yaw: 1.08, pitch: 0.54, lean: 2.8, long: 0.16, wide: 0.11, thick: 0.07 },
];

/** Locks falling down the back and sides, so no style leaves a smooth dome with a clean rim. */
const BACK_LOCKS: readonly Lock[] = [
  { yaw: 1.52, pitch: 0.5, lean: Math.PI, long: 0.34, wide: 0.15, thick: 0.08 },
  { yaw: 1.98, pitch: 0.46, lean: Math.PI, long: 0.38, wide: 0.17, thick: 0.09 },
  { yaw: 2.5, pitch: 0.42, lean: Math.PI, long: 0.42, wide: 0.18, thick: 0.1 },
  { yaw: 3.1, pitch: 0.4, lean: Math.PI, long: 0.44, wide: 0.19, thick: 0.1 },
  { yaw: -2.5, pitch: 0.42, lean: Math.PI, long: 0.42, wide: 0.18, thick: 0.1 },
  { yaw: -1.98, pitch: 0.46, lean: Math.PI, long: 0.38, wide: 0.17, thick: 0.09 },
  { yaw: -1.52, pitch: 0.5, lean: Math.PI, long: 0.34, wide: 0.15, thick: 0.08 },
];

/** Short front hair that breaks the hairline of a parted style. */
const SIDE_PART_LOCKS: readonly Lock[] = [
  { yaw: -0.56, pitch: 0.7, lean: -1.3, long: 0.34, wide: 0.13, thick: 0.08 },
  { yaw: -0.14, pitch: 0.72, lean: -0.5, long: 0.4, wide: 0.16, thick: 0.1 },
  { yaw: 0.28, pitch: 0.7, lean: -1, long: 0.46, wide: 0.15, thick: 0.1 },
  { yaw: 0.72, pitch: 0.58, lean: -1.2, long: 0.42, wide: 0.14, thick: 0.09 },
];

/** A jaw-length bob: side curtains over the ears, full at the back, parted on the crown. */
const BOB_CAP_SHARE = 0.56;
const BOB_CAP_TILT = -0.4;
const BOB_BLOBS: readonly Blob[] = [
  { size: 0.54, at: [0.74, -0.16, -0.06], stretch: [0.62, 1.32, 1.15] },
  { size: 0.54, at: [-0.74, -0.16, -0.06], stretch: [0.62, 1.32, 1.15] },
  { size: 0.86, at: [0, -0.12, -0.4], stretch: [1.14, 1, 0.74] },
  { size: 0.34, at: [0.36, 0.72, 0.58], stretch: [1.35, 0.58, 0.72] },
  { size: 0.24, at: [-0.44, 0.78, 0.52], stretch: [1.2, 0.55, 0.72] },
];

/** Tousled walking hair: uneven clumps on top, with a few greyer ones over the temples. */
const TOUSLED_BLOBS: readonly Blob[] = [
  { size: 0.3, at: [0.34, 0.8, 0.3] },
  { size: 0.28, at: [-0.36, 0.84, 0.2] },
  { size: 0.26, at: [0.02, 0.98, -0.06] },
  { size: 0.24, at: [-0.7, 0.5, 0.36] },
  { size: 0.25, at: [0.72, 0.5, 0.34] },
  { size: 0.2, at: [0.4, 0.62, 0.72], stretch: [1, 0.85, 0.7] },
  { size: 0.22, at: [0, 0.68, 0.76], stretch: [1.1, 0.9, 0.7] },
  { size: 0.18, at: [-0.38, 0.6, 0.74], stretch: [1, 0.9, 0.7] },
];
const TOUSLED_GREY_BLOBS: readonly Blob[] = [
  { size: 0.22, at: [0.86, 0.2, 0.08], stretch: [0.7, 1.2, 1] },
  { size: 0.22, at: [-0.86, 0.2, 0.08], stretch: [0.7, 1.2, 1] },
  { size: 0.18, at: [0.5, 0.88, 0.1] },
];
const GREY_MIX = 0.5;
const GREY_TARGET = 0xb8b8bc;

/** White hair combed back from a high forehead, puffed at the sides. */
const COTTON_CAP_SHARE = 0.4;
const COTTON_CAP_TILT = -0.95;
const COTTON_BLOBS: readonly Blob[] = [
  { size: 0.42, at: [0.84, 0.26, -0.22], stretch: [0.85, 1, 1.1] },
  { size: 0.42, at: [-0.84, 0.26, -0.22], stretch: [0.85, 1, 1.1] },
  { size: 0.56, at: [0, 0.28, -0.72], stretch: [1.4, 1, 0.74] },
  { size: 0.46, at: [0, 0.76, -0.14], stretch: [1.32, 0.62, 1.32] },
];

/** A short flat brush cut. */
const CREW_CAP_SHARE = 0.46;
const CREW_CAP_TILT = -0.62;
const CREW_BLOBS: readonly Blob[] = [
  { size: 0.26, at: [0.5, 0.74, 0.32] },
  { size: 0.28, at: [0.02, 0.86, 0.42] },
  { size: 0.26, at: [-0.5, 0.74, 0.32] },
  { size: 0.28, at: [0.34, 0.9, -0.1] },
  { size: 0.28, at: [-0.34, 0.9, -0.1] },
];

/** What shows under a cap: the back and sides, sideburns and a little at the front. */

/** Spikes of the spiky style, by yaw and pitch from the front of the head, in radians. */
const SPIKES: ReadonlyArray<readonly [number, number]> = [
  [0, 0.95],
  [0.75, 0.95],
  [-0.75, 0.95],
  [1.6, 0.8],
  [-1.6, 0.8],
  [2.5, 0.85],
  [-2.5, 0.85],
  [3.14, 0.75],
  [0, 1.45],
  [1.57, 1.3],
  [-1.57, 1.3],
];
const SPIKE_LENGTH = 0.62;
const SPIKE_WIDTH = 0.26;
const SPIKE_SEATED = 0.86;

/** Adds the sharp cones of the spiky style. */
function addSpikes(part: PartBuilder, radius: number, color: number): void {
  for (const [yaw, pitch] of SPIKES) {
    const direction = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const spin = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction),
    );
    const seat = direction.multiplyScalar(radius * SPIKE_SEATED + SPIKE_LENGTH * radius * HALF);
    const cone: GeometryBuilder = () =>
      new THREE.ConeGeometry(SPIKE_WIDTH * radius, SPIKE_LENGTH * radius, RADIAL_SEGMENTS);
    part.solid(cone, color, {
      position: [seat.x, seat.y, seat.z],
      rotation: [spin.x, spin.y, spin.z],
    });
  }
}

/** The styles that sit under a full cap of hair, or lie close and soft. */
type CappedStyle = 'swept' | 'bob' | 'tousled' | 'cotton' | 'crew';

/** Adds hair that is built on a cap: swept, bob, tousled, cotton and crew. */
function addCappedHair(part: PartBuilder, style: CappedStyle, radius: number, color: number): void {
  switch (style) {
    case 'swept':
      addCap(part, radius, color, SWEPT_CAP_SHARE, SWEPT_CAP_TILT);
      addBlobs(part, radius, color, SWEPT_BLOBS);
      addLocks(part, radius, color, SWEPT_LOCKS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    case 'bob':
      addCap(part, radius, color, BOB_CAP_SHARE, BOB_CAP_TILT);
      addBlobs(part, radius, color, BOB_BLOBS);
      addLocks(part, radius, color, BOB_LOCKS);
      return;
    case 'tousled': {
      const grey = new THREE.Color(color).lerp(new THREE.Color(GREY_TARGET), GREY_MIX).getHex();
      addCap(part, radius, color, HIGH_CAP_SHARE, HIGH_CAP_TILT);
      addBlobs(part, radius, color, TOUSLED_BLOBS);
      addBlobs(part, radius, grey, TOUSLED_GREY_BLOBS);
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      addLocks(part, radius, color, HAIRLINE_LOCKS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    }
    case 'cotton':
      addCap(part, radius, color, COTTON_CAP_SHARE, COTTON_CAP_TILT);
      addBlobs(part, radius, color, COTTON_BLOBS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    case 'crew':
      addCap(part, radius, color, CREW_CAP_SHARE, CREW_CAP_TILT);
      addBlobs(part, radius, color, CREW_BLOBS);
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      addLocks(part, radius, color, HAIRLINE_LOCKS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
  }
}

/** Adds every other style of hair. */
function addOtherHair(
  part: PartBuilder,
  style: Exclude<HairStyle, CappedStyle>,
  radius: number,
  color: number,
): void {
  switch (style) {
    case 'hooded':
      return;
    case 'quiff':
      addCap(part, radius, color, HIGH_CAP_SHARE, HIGH_CAP_TILT);
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      addLocks(part, radius, color, HAIRLINE_LOCKS);
      addLocks(part, radius, color, QUIFF_LOCKS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    case 'sidePart':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      addLocks(part, radius, color, SIDE_PART_LOCKS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    case 'shaved':
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      return;
    case 'floppy':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, FLOPPY_BLOBS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    case 'receding':
      addBlobs(part, radius, color, RECEDING_BLOBS);
      addLocks(part, radius, color, RECEDING_LOCKS);
      return;
    case 'combed':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      addLocks(part, radius, color, COMBED_LOCKS);
      addLocks(part, radius, color, BACK_LOCKS);
      return;
    case 'spiky':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addSpikes(part, radius, color);
      return;
    case 'mane':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, MANE_BLOBS);
      return;
  }
}

/** Adds the hair of a style to a head part. */
export function addHair(part: PartBuilder, style: HairStyle, radius: number, color: number): void {
  switch (style) {
    case 'swept':
    case 'bob':
    case 'tousled':
    case 'cotton':
    case 'crew':
      addCappedHair(part, style, radius, color);
      return;
    default:
      addOtherHair(part, style, radius, color);
  }
}
