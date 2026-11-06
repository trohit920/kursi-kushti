/**
 * Umbrellas over a crowd: instanced domes and stalks on the seats of the main stand, so they cost two
 * draw calls and follow the crowd's density, leaving no umbrella over an empty seat. They stay put
 * while the people under them hop.
 */

import * as THREE from 'three';
import type { SurfaceFinish } from './materials';

/** How a crowd's umbrellas look, in scene units above a seat. */
export interface CanopyStyle {
  radius: number;
  /** Height of the dome's rim above a seat. */
  y: number;
  stalkRadius: number;
  stalkHeight: number;
  /** How far below the rim the stalk starts. */
  stalkDrop: number;
  stalkColor: number;
  colors: readonly number[];
}

/** Name of the dome mesh, for checks. */
export const CANOPY_DOME_NAME = 'canopyDomes';

const DOME_WIDTH_SEGMENTS = 8;
const DOME_HEIGHT_SEGMENTS = 3;
const STALK_SEGMENTS = 8;
const HALF = 0.5;
const FALLBACK_COLOR = 0;
/** Just off white, so this shared surface is not also the crowd's: only domes show both sides. */
const DOME_TINT = 0xfffffe;

/** Where an umbrella goes: the seat's number and its place. */
export interface CanopySeat {
  number: number;
  x: number;
  y: number;
  z: number;
}

/** Builds a surface for instance colours. */
type CanopySurface = (color: number, finish: SurfaceFinish) => THREE.MeshStandardMaterial;

/** The umbrellas of one crowd, with seats in the crowd's fill order. */
export class CrowdCanopy {
  readonly domes: THREE.InstancedMesh;
  readonly stalks: THREE.InstancedMesh;

  constructor(surface: CanopySurface, style: CanopyStyle, seats: readonly CanopySeat[]) {
    const domeMaterial = surface(DOME_TINT, 'rubber');
    domeMaterial.side = THREE.DoubleSide;
    this.domes = new THREE.InstancedMesh(
      new THREE.SphereGeometry(
        style.radius,
        DOME_WIDTH_SEGMENTS,
        DOME_HEIGHT_SEGMENTS,
        0,
        Math.PI * 2,
        0,
        Math.PI * HALF,
      ),
      domeMaterial,
      seats.length,
    );
    this.domes.name = CANOPY_DOME_NAME;
    this.stalks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(
        style.stalkRadius,
        style.stalkRadius,
        style.stalkHeight,
        STALK_SEGMENTS,
      ),
      surface(style.stalkColor, 'rubber'),
      seats.length,
    );
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const stalkOffset = style.y - style.stalkDrop + style.stalkHeight * HALF;
    seats.forEach((seat, index) => {
      this.domes.setMatrixAt(index, matrix.makeTranslation(seat.x, seat.y + style.y, seat.z));
      this.stalks.setMatrixAt(index, matrix.makeTranslation(seat.x, seat.y + stalkOffset, seat.z));
      const hex = style.colors[seat.number % style.colors.length] ?? FALLBACK_COLOR;
      this.domes.setColorAt(index, color.setHex(hex));
    });
    for (const mesh of [this.domes, this.stalks]) mesh.frustumCulled = false;
  }

  /** Shows umbrellas over the first of the seats, in fill order. */
  setShown(count: number): void {
    this.domes.count = count;
    this.stalks.count = count;
  }
}
