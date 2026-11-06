/**
 * Hand-held comic props of specials and supers, each one generic and blank: walking stick, road sign,
 * whiteboard, toy van, gavel, bench, chair, microphone, lectern, cricket bat, camera, photo book and
 * long scarf. Each extends from the fist along the forearm (local -y), so the arm aims it. None has
 * words, symbols or flags; the whiteboard holds only dots and lines.
 */

import * as THREE from 'three';
import {
  boxOf,
  capsuleOf,
  dotGeometry,
  PartBuilder,
  type RigMaterials,
  sphereOf,
  taperOf,
} from './rigParts';

const HALF = 0.5;
const WOOD = 0x8a5a33;
const DARK_WOOD = 0x5f3a20;
const STEEL = 0xc9cdd6;
const DARK = 0x2a2c3a;
const BRASS = 0xc99a3c;
const CYLINDER_SEGMENTS = 12;

/** One built prop: its group, and what moves with the progress of the attack. */
export interface BuiltMoveProp {
  group: THREE.Object3D;
  update?(progress: number): void;
}

const STICK_LENGTH = 1.7;
const STICK_RADIUS = 0.05;
const STICK_ABOVE_FIST = 0.28;
const STICK_GRIP_LENGTH = 0.22;
const STICK_GRIP_RADIUS = 0.066;
const STICK_FERRULE_RADIUS = 0.066;
const STICK_FERRULE_LENGTH = 0.1;

/** Builds a plain long walking staff with a grip and a metal tip. */
export function buildWalkingStick(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  const far = -(STICK_LENGTH - STICK_ABOVE_FIST);
  part.outlined(capsuleOf(STICK_RADIUS, STICK_LENGTH), WOOD, {
    position: [0, STICK_ABOVE_FIST - STICK_LENGTH * HALF, 0],
  });
  part.outlined(capsuleOf(STICK_GRIP_RADIUS, STICK_GRIP_LENGTH), DARK);
  part.outlined(capsuleOf(STICK_FERRULE_RADIUS, STICK_FERRULE_LENGTH), STEEL, {
    position: [0, far, 0],
  });
  return part.build(materials);
}

const POST_RADIUS = 0.05;
const POST_LENGTH = 0.86;
const POST_COLOR = 0x8a8f9c;
const SIGN_WIDTH = 1.05;
const SIGN_HEIGHT = 0.64;
const SIGN_THICK = 0.05;
const SIGN_COLOR = 0x2f6d9e;
const SIGN_FACE_COLOR = 0xe9e4d4;
const SIGN_FACE_SHARE = 0.84;
const SIGN_FACE_PROUD = 1.3;

/** Builds a blank road sign on a post, used as a mallet. */
export function buildRoadSign(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(capsuleOf(POST_RADIUS, POST_LENGTH), POST_COLOR, {
    position: [0, -POST_LENGTH * HALF, 0],
  });
  const y = -POST_LENGTH - SIGN_HEIGHT * HALF;
  part.outlined(boxOf(SIGN_WIDTH, SIGN_HEIGHT, SIGN_THICK), SIGN_COLOR, { position: [0, y, 0] });
  part.lit(
    new THREE.BoxGeometry(
      SIGN_WIDTH * SIGN_FACE_SHARE,
      SIGN_HEIGHT * SIGN_FACE_SHARE,
      SIGN_THICK * SIGN_FACE_PROUD,
    ),
    SIGN_FACE_COLOR,
    { position: [0, y, 0] },
  );
  return part.build(materials);
}

const WB_WIDTH = 1.36;
const WB_HEIGHT = 0.96;
const WB_THICK = 0.06;
const WB_FRAME_COLOR = 0x8e93a3;
const WB_FACE_COLOR = 0xf3f3ee;
const WB_FACE_SHARE = 0.9;
const WB_FACE_PROUD = 1.2;
const WB_POLE_LENGTH = 0.42;
const WB_POLE_RADIUS = 0.045;
const WB_DOT_COLOR = 0xc23a4a;
const WB_LINE_COLOR = 0x3a6ac2;
const WB_DOT_RADIUS = 0.055;
const WB_LINE_RADIUS = 0.016;
/** Booth map on the board, from its centre in scene units: dots joined by plain lines. */
const WB_DOTS: ReadonlyArray<readonly [number, number]> = [
  [-0.42, 0.24],
  [0, 0.28],
  [0.42, 0.18],
  [-0.24, -0.2],
  [0.26, -0.24],
];
const WB_LINKS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 3],
  [1, 4],
  [2, 4],
  [3, 4],
];

/** Adds one line of the booth map to one face of the board. */
function addBoardLink(
  part: PartBuilder,
  link: readonly [number, number],
  y: number,
  z: number,
): void {
  const from = WB_DOTS[link[0]];
  const to = WB_DOTS[link[1]];
  if (from === undefined || to === undefined) return;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  part.unlit(
    new THREE.CylinderGeometry(WB_LINE_RADIUS, WB_LINE_RADIUS, Math.hypot(dx, dy), 6),
    WB_LINE_COLOR,
    {
      position: [(from[0] + to[0]) * HALF, y + (from[1] + to[1]) * HALF, z],
      rotation: [0, 0, Math.atan2(dy, dx) - Math.PI * HALF],
    },
  );
}

/** Builds a whiteboard on a pole, with a booth map of dots and lines and no writing. */
export function buildWhiteboard(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(capsuleOf(WB_POLE_RADIUS, WB_POLE_LENGTH), WB_FRAME_COLOR, {
    position: [0, -WB_POLE_LENGTH * HALF, 0],
  });
  const y = -WB_POLE_LENGTH - WB_HEIGHT * HALF;
  part.outlined(boxOf(WB_WIDTH, WB_HEIGHT, WB_THICK), WB_FRAME_COLOR, { position: [0, y, 0] });
  part.lit(
    new THREE.BoxGeometry(
      WB_WIDTH * WB_FACE_SHARE,
      WB_HEIGHT * WB_FACE_SHARE,
      WB_THICK * WB_FACE_PROUD,
    ),
    WB_FACE_COLOR,
    { position: [0, y, 0] },
  );
  for (const face of [1, -1]) {
    const z = face * WB_THICK * WB_FACE_PROUD * HALF;
    for (const link of WB_LINKS) addBoardLink(part, link, y, z);
    for (const [dotX, dotY] of WB_DOTS) {
      part.unlit(dotGeometry(WB_DOT_RADIUS), WB_DOT_COLOR, { position: [dotX, y + dotY, z] });
    }
  }
  return part.build(materials);
}

const VAN_LENGTH = 1.05;
const VAN_HEIGHT = 0.5;
const VAN_WIDTH = 0.52;
const VAN_COLOR = 0xd5dae2;
const VAN_ROOF_COLOR = 0xaeb4c0;
const VAN_ROOF_HEIGHT = 0.08;
const VAN_WINDOW_COLOR = 0x35475c;
const VAN_WINDOW_WIDTH = 0.26;
const VAN_WINDOW_HEIGHT = 0.2;
const VAN_WINDOW_X_SHARE = 0.3;
const VAN_WINDOW_RISE = 0.08;
const VAN_SKIN = 0.012;
const VAN_WHEEL_RADIUS = 0.13;
const VAN_WHEEL_THICK = 0.08;
const VAN_WHEEL_X_SHARE = 0.32;
const VAN_Y = -0.42;

/** Builds a plain toy van with no markings, held from above by the roof. */
export function buildToyVan(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(boxOf(VAN_LENGTH, VAN_HEIGHT, VAN_WIDTH), VAN_COLOR, { position: [0, VAN_Y, 0] });
  part.lit(new THREE.BoxGeometry(VAN_LENGTH, VAN_ROOF_HEIGHT, VAN_WIDTH), VAN_ROOF_COLOR, {
    position: [0, VAN_Y + VAN_HEIGHT * HALF, 0],
  });
  for (const face of [1, -1]) {
    for (const end of [1, -1]) {
      part.unlit(
        new THREE.BoxGeometry(VAN_WINDOW_WIDTH, VAN_WINDOW_HEIGHT, VAN_SKIN),
        VAN_WINDOW_COLOR,
        {
          position: [
            end * VAN_LENGTH * VAN_WINDOW_X_SHARE,
            VAN_Y + VAN_WINDOW_RISE,
            face * VAN_WIDTH * HALF,
          ],
        },
      );
      part.outlined(taperOf(VAN_WHEEL_RADIUS, VAN_WHEEL_RADIUS, VAN_WHEEL_THICK), DARK, {
        position: [
          end * VAN_LENGTH * VAN_WHEEL_X_SHARE,
          VAN_Y - VAN_HEIGHT * HALF,
          face * VAN_WIDTH * HALF,
        ],
        rotation: [Math.PI * HALF, 0, 0],
      });
    }
  }
  return part.build(materials);
}

const GAVEL_HANDLE_RADIUS = 0.05;
const GAVEL_HANDLE_LENGTH = 0.86;
const GAVEL_HEAD_RADIUS = 0.2;
const GAVEL_HEAD_LENGTH = 0.56;
const GAVEL_BAND_RADIUS_SHARE = 1.05;
const GAVEL_BAND_WIDTH = 0.05;
const GAVEL_BAND_AT = 0.13;
const GAVEL_HANDLE_ABOVE = 0.14;

/** Builds a big plain wooden gavel, its head across the far end of the handle. */
export function buildGavel(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  const far = GAVEL_HANDLE_ABOVE - GAVEL_HANDLE_LENGTH;
  part.outlined(capsuleOf(GAVEL_HANDLE_RADIUS, GAVEL_HANDLE_LENGTH), WOOD, {
    position: [0, GAVEL_HANDLE_ABOVE - GAVEL_HANDLE_LENGTH * HALF, 0],
  });
  part.outlined(taperOf(GAVEL_HEAD_RADIUS, GAVEL_HEAD_RADIUS, GAVEL_HEAD_LENGTH), DARK_WOOD, {
    position: [0, far, 0],
    rotation: [0, 0, Math.PI * HALF],
  });
  for (const side of [1, -1]) {
    const radius = GAVEL_HEAD_RADIUS * GAVEL_BAND_RADIUS_SHARE;
    part.lit(
      new THREE.CylinderGeometry(radius, radius, GAVEL_BAND_WIDTH, CYLINDER_SEGMENTS),
      BRASS,
      {
        position: [side * GAVEL_BAND_AT, far, 0],
        rotation: [0, 0, Math.PI * HALF],
      },
    );
  }
  return part.build(materials);
}

const SEAT_WOOD = 0xa9744a;
const BENCH_WIDTH = 1.8;
const BENCH_SEAT_HEIGHT = 0.11;
const BENCH_DEPTH = 0.4;
const BENCH_LEG_WIDTH = 0.11;
const BENCH_LEG_LENGTH = 0.42;
const BENCH_LEG_X_SHARE = 0.4;
const BENCH_Y = -0.26;

/** Builds a long plain wooden bench gripped under the middle of its seat. */
export function buildBench(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(boxOf(BENCH_WIDTH, BENCH_SEAT_HEIGHT, BENCH_DEPTH), SEAT_WOOD, {
    position: [0, BENCH_Y, 0],
  });
  for (const side of [1, -1]) {
    part.outlined(boxOf(BENCH_LEG_WIDTH, BENCH_LEG_LENGTH, BENCH_DEPTH), DARK_WOOD, {
      position: [side * BENCH_WIDTH * BENCH_LEG_X_SHARE, BENCH_Y - BENCH_LEG_LENGTH * HALF, 0],
    });
  }
  return part.build(materials);
}

const CHAIR_FRAME = 0x6d7282;
const CHAIR_SEAT = 0x8e5a34;
const CHAIR_WIDTH = 0.62;
const CHAIR_BACK_HEIGHT = 0.56;
const CHAIR_SEAT_DEPTH = 0.58;
const CHAIR_THICK = 0.07;
const CHAIR_LEG_LENGTH = 0.52;
const CHAIR_LEG_RADIUS = 0.035;
const CHAIR_SEAT_Y = -0.62;

/** Builds a plain office chair held by the top of its back, seat and legs swinging out. */
export function buildChair(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(boxOf(CHAIR_WIDTH, CHAIR_BACK_HEIGHT, CHAIR_THICK), CHAIR_SEAT, {
    position: [0, -CHAIR_BACK_HEIGHT * HALF, 0],
  });
  part.outlined(boxOf(CHAIR_WIDTH, CHAIR_THICK, CHAIR_SEAT_DEPTH), CHAIR_SEAT, {
    position: [0, CHAIR_SEAT_Y, CHAIR_SEAT_DEPTH * HALF],
  });
  for (const side of [1, -1]) {
    for (const end of [0, 1]) {
      part.outlined(capsuleOf(CHAIR_LEG_RADIUS, CHAIR_LEG_LENGTH), CHAIR_FRAME, {
        position: [
          side * CHAIR_WIDTH * HALF,
          CHAIR_SEAT_Y - CHAIR_LEG_LENGTH * HALF,
          end * CHAIR_SEAT_DEPTH,
        ],
      });
    }
  }
  return part.build(materials);
}

const MIC_HANDLE_RADIUS = 0.055;
const MIC_HANDLE_LENGTH = 0.46;
const MIC_HEAD_RADIUS = 0.17;
const MIC_BAND_COLOR = 0x8e93a3;
const MIC_BLOCK_SIZE = 0.2;
const MIC_BLOCK_COLOR = 0x3a6ac2;
const MIC_BLOCK_AT = 0.3;
const MIC_HEAD_FAR_SHARE = 1.28;

/** Builds a big press microphone with a blank block on its stem. */
export function buildPressMic(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(capsuleOf(MIC_HANDLE_RADIUS, MIC_HANDLE_LENGTH), DARK, {
    position: [0, -MIC_HANDLE_LENGTH * HALF, 0],
  });
  part.outlined(boxOf(MIC_BLOCK_SIZE, MIC_BLOCK_SIZE, MIC_BLOCK_SIZE), MIC_BLOCK_COLOR, {
    position: [0, -MIC_BLOCK_AT, 0],
  });
  part.outlined(sphereOf(MIC_HEAD_RADIUS), MIC_BAND_COLOR, {
    position: [0, -MIC_HANDLE_LENGTH * MIC_HEAD_FAR_SHARE, 0],
  });
  return part.build(materials);
}

const LECTERN_TOP_WIDTH = 0.6;
const LECTERN_BOTTOM_WIDTH = 0.38;
const LECTERN_HEIGHT = 0.82;
const LECTERN_SIDES = 4;
const LECTERN_TOP_HEIGHT = 0.09;
const LECTERN_TOP_SCALE = 1.5;
const LECTERN_DEPTH_SCALE = 0.62;
const LECTERN_COLOR = 0x7a4a2a;
const LECTERN_TOP_COLOR = 0x5a3620;
const LECTERN_Y_SHARE = 0.14;

/** Builds a plain wooden lectern with an empty front, swung like a mallet. */
export function buildLectern(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  const y = -LECTERN_HEIGHT * LECTERN_Y_SHARE - LECTERN_HEIGHT * HALF;
  part.outlined(
    (extra) =>
      new THREE.CylinderGeometry(
        LECTERN_BOTTOM_WIDTH + extra,
        LECTERN_TOP_WIDTH + extra,
        LECTERN_HEIGHT + extra,
        LECTERN_SIDES,
      ),
    LECTERN_COLOR,
    {
      position: [0, y, 0],
      rotation: [0, Math.PI / LECTERN_SIDES, 0],
      scale: [1, 1, LECTERN_DEPTH_SCALE],
    },
  );
  part.outlined(
    boxOf(LECTERN_TOP_WIDTH * LECTERN_TOP_SCALE, LECTERN_TOP_HEIGHT, LECTERN_TOP_WIDTH),
    LECTERN_TOP_COLOR,
    { position: [0, y - LECTERN_HEIGHT * HALF, 0] },
  );
  return part.build(materials);
}

const BAT_GRIP_RADIUS = 0.04;
const BAT_GRIP_LENGTH = 0.42;
const BAT_GRIP_COLOR = 0x20202c;
const BAT_BLADE_WIDTH = 0.24;
const BAT_BLADE_LENGTH = 1.02;
const BAT_BLADE_THICK = 0.09;
const BAT_COLOR = 0xe2c58f;
const BAT_GRIP_ABOVE = 0.1;

/** Builds a plain cricket bat with no maker's mark. */
export function buildCricketBat(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(capsuleOf(BAT_GRIP_RADIUS, BAT_GRIP_LENGTH), BAT_GRIP_COLOR, {
    position: [0, BAT_GRIP_ABOVE - BAT_GRIP_LENGTH * HALF, 0],
  });
  const bladeTop = BAT_GRIP_ABOVE - BAT_GRIP_LENGTH;
  part.outlined(boxOf(BAT_BLADE_WIDTH, BAT_BLADE_LENGTH, BAT_BLADE_THICK), BAT_COLOR, {
    position: [0, bladeTop - BAT_BLADE_LENGTH * HALF, 0],
  });
  return part.build(materials);
}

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
  const part = new PartBuilder();
  part.outlined(boxOf(BIG_CAMERA_WIDTH, BIG_CAMERA_HEIGHT, BIG_CAMERA_DEPTH), BIG_CAMERA_COLOR, {
    position: [0, BIG_CAMERA_Y, 0],
  });
  const lensY = BIG_CAMERA_Y - BIG_CAMERA_HEIGHT * HALF - BIG_LENS_LENGTH * HALF;
  part.outlined(taperOf(BIG_LENS_RADIUS, BIG_LENS_RADIUS, BIG_LENS_LENGTH), BIG_LENS_COLOR, {
    position: [0, lensY, 0],
  });
  const glassRadius = BIG_LENS_RADIUS * BIG_GLASS_SHARE;
  part.lit(
    new THREE.CylinderGeometry(glassRadius, glassRadius, BIG_GLASS_DEPTH, CYLINDER_SEGMENTS),
    BIG_LENS_GLASS,
    { position: [0, lensY - BIG_LENS_LENGTH * HALF, 0] },
  );
  const group = part.build(materials);
  const flash = new PartBuilder().unlit(dotGeometry(FLASH_RADIUS), FLASH_COLOR).build(materials);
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

const BOOK_WIDTH = 1.15;
const BOOK_HEIGHT = 0.86;
const BOOK_THICK = 0.2;
const BOOK_COVER_COLOR = 0x7a2f2a;
const BOOK_PAGES_COLOR = 0xeee6d2;
const BOOK_PAGES_SHARE = 0.68;
const BOOK_PAGES_INSET = 0.94;
const BOOK_Y = -0.56;

/** Builds a huge coffee-table book with a blank cover. */
export function buildPhotoBook(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(boxOf(BOOK_WIDTH, BOOK_HEIGHT, BOOK_THICK), BOOK_COVER_COLOR, {
    position: [0, BOOK_Y, 0],
  });
  part.lit(
    new THREE.BoxGeometry(
      BOOK_WIDTH * BOOK_PAGES_INSET,
      BOOK_HEIGHT + BOOK_PAGES_SHARE * BOOK_THICK * HALF,
      BOOK_THICK * BOOK_PAGES_SHARE,
    ),
    BOOK_PAGES_COLOR,
    { position: [0, BOOK_Y, 0] },
  );
  return part.build(materials);
}

const SCARF_BLACK = 0x121216;
const SCARF_RED = 0xd6282e;
const SCARF_LINKS = 8;
const SCARF_LINK_LENGTH = 0.27;
const SCARF_WIDTH = 0.3;
const SCARF_THICK = 0.035;
const SCARF_CURL = 0.2;
const SCARF_SWAY_RADIANS = 14;
const SCARF_SWAY_SIZE = 0.3;

/** Builds a long black-and-red scarf that snaps about as it swings. */
export function buildLongScarf(materials: RigMaterials): BuiltMoveProp {
  const part = new PartBuilder();
  let x = 0;
  let y = 0;
  for (let i = 0; i < SCARF_LINKS; i++) {
    const bend = Math.sin(i * SCARF_CURL * Math.PI) * SCARF_CURL * (i + 1) * HALF;
    x -= Math.sin(bend) * SCARF_LINK_LENGTH;
    y -= Math.cos(bend) * SCARF_LINK_LENGTH;
    part.outlined(
      boxOf(SCARF_WIDTH, SCARF_LINK_LENGTH * 1.08, SCARF_THICK),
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
