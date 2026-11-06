/**
 * Hand-held props with a moving part: the big camera, whose flash bursts as the move lands, and the
 * long scarf, which snaps about as it swings. Each extends from the fist along the forearm (local -y).
 * Both are blank, with no words, symbols or flags.
 */

import * as THREE from 'three';
import type { BuiltMoveProp } from './handProps';
import { boxOf, dotGeometry, PartBuilder, type RigMaterials, taperOf } from './rigParts';

const HALF = 0.5;
const CYLINDER_SEGMENTS = 12;

const BIG_CAMERA_COLOR = 0x23232b;
const BIG_CAMERA_WIDTH = 0.86;
const BIG_CAMERA_DEPTH = 0.5;
const BIG_CAMERA_HEIGHT = 0.4;
const BIG_CAMERA_Y = -0.3;
const BIG_LENS_RADIUS = 0.22;
const BIG_LENS_LENGTH = 0.46;
const BIG_LENS_COLOR = 0x6d7282;
const BIG_LENS_GLASS = 0x3d6d8f;
const BIG_GLASS_SHARE = 0.78;
const BIG_GLASS_DEPTH = 0.02;
const FLASH_COLOR = 0xfff6c8;
const FLASH_RADIUS = 0.2;
const FLASH_AT: readonly [number, number, number] = [0.26, -0.86, 0.14];
const FLASH_START = 0.32;
const FLASH_END = 0.52;
const FLASH_GROWTH = 3.2;

/** Builds a big camera with its lens out along the arm; its flash bursts as the move lands. */
export function buildBigCamera(materials: RigMaterials): BuiltMoveProp {
  const part = new PartBuilder('hard');
  part.solid(boxOf(BIG_CAMERA_WIDTH, BIG_CAMERA_HEIGHT, BIG_CAMERA_DEPTH), BIG_CAMERA_COLOR, {
    position: [0, BIG_CAMERA_Y, 0],
  });
  const lensY = BIG_CAMERA_Y - BIG_CAMERA_HEIGHT * HALF - BIG_LENS_LENGTH * HALF;
  part.solid(taperOf(BIG_LENS_RADIUS, BIG_LENS_RADIUS, BIG_LENS_LENGTH), BIG_LENS_COLOR, {
    position: [0, lensY, 0],
  });
  const glassRadius = BIG_LENS_RADIUS * BIG_GLASS_SHARE;
  part.lit(
    new THREE.CylinderGeometry(glassRadius, glassRadius, BIG_GLASS_DEPTH, CYLINDER_SEGMENTS),
    BIG_LENS_GLASS,
    { position: [0, lensY - BIG_LENS_LENGTH * HALF, 0] },
  );
  const group = part.build(materials);
  const flash = new PartBuilder('hard')
    .unlit(dotGeometry(FLASH_RADIUS), FLASH_COLOR)
    .build(materials);
  flash.position.set(...FLASH_AT);
  group.add(flash);
  return {
    group,
    update: (progress) => {
      const age = (progress - FLASH_START) / (FLASH_END - FLASH_START);
      const burst = age > 0 && age < 1 ? Math.sin(age * Math.PI) : 0;
      flash.visible = burst > 0;
      flash.scale.setScalar(burst * FLASH_GROWTH);
    },
  };
}

const SCARF_BLACK = 0x121216;
const SCARF_RED = 0xd6282e;
const SCARF_LINKS = 8;
const SCARF_LINK_LENGTH = 0.27;
const SCARF_WIDTH = 0.3;
const SCARF_THICK = 0.035;
const SCARF_CURL = 0.2;
/** Links overlap a little, so no gap opens where the scarf bends. */
const SCARF_LINK_OVERLAP = 1.08;
const SCARF_SWAY_RADIANS = 14;
const SCARF_SWAY_SIZE = 0.3;

/** Builds a long black-and-red scarf that snaps about as it swings. */
export function buildLongScarf(materials: RigMaterials): BuiltMoveProp {
  const part = new PartBuilder('hard');
  let x = 0;
  let y = 0;
  for (let i = 0; i < SCARF_LINKS; i++) {
    const bend = Math.sin(i * SCARF_CURL * Math.PI) * SCARF_CURL * (i + 1) * HALF;
    x -= Math.sin(bend) * SCARF_LINK_LENGTH;
    y -= Math.cos(bend) * SCARF_LINK_LENGTH;
    part.solid(
      boxOf(SCARF_WIDTH, SCARF_LINK_LENGTH * SCARF_LINK_OVERLAP, SCARF_THICK),
      i % 2 === 0 ? SCARF_BLACK : SCARF_RED,
      { position: [x, y, 0], rotation: [0, 0, bend] },
    );
  }
  const group = part.build(materials);
  return {
    group,
    update: (progress) => {
      group.rotation.z = Math.sin(progress * SCARF_SWAY_RADIANS) * SCARF_SWAY_SIZE;
    },
  };
}
