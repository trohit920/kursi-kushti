import { describe, expect, it } from 'vitest';
import { ARENA_DEPTH, ARENA_WIDTH } from '../../src/core/constants';
import { ASSEMBLY_HALL } from '../../src/render/arenas/assemblyHall';
import { COUNTING_HALL } from '../../src/render/arenas/countingHall';
import { DEBATE_STUDIO } from '../../src/render/arenas/debateStudio';
import {
  arenaCrowd,
  BACKDROP_SHIFT,
  GROUND_DEPTH,
  GROUND_FRONT_Z,
  GROUND_WIDTH,
  SKY_WALL_HEIGHT,
  SKY_WALL_WIDTH,
  SKY_WALL_Z,
} from '../../src/render/arenas/kit';
import { MONSOON_STAGE } from '../../src/render/arenas/monsoonStage';
import { PACKED_RALLY } from '../../src/render/arenas/packedRally';
import { RALLY_GROUND } from '../../src/render/arenas/rallyGround';
import {
  FrameSubjects,
  frameCamera,
  projectPoint,
  safeFrameFor,
  viewRay,
} from '../../src/render/cameraFraming';
import { seatAt } from '../../src/render/crowd';
import { worldToSceneX, worldToSceneZ } from '../../src/render/viewMath';

const VIEWPORTS: ReadonlyArray<readonly [number, number]> = [
  [1280, 720],
  [844, 390],
  [1920, 1080],
  [2560, 1080],
  [1024, 768],
  [390, 844],
];
const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [ARENA_WIDTH, 0],
  [0, ARENA_DEPTH],
  [ARENA_WIDTH, ARENA_DEPTH],
  [800, 450],
];
const SCREEN_EDGES: readonly number[] = [-1, 0, 1];
const RECIPES = [
  RALLY_GROUND,
  PACKED_RALLY,
  COUNTING_HALL,
  MONSOON_STAGE,
  ASSEMBLY_HALL,
  DEBATE_STUDIO,
];
const FLOOR_HALF_X = 8;
const FLOOR_HALF_Z = 4.5;
const FLOOR_CLEARANCE = 0.8;

/** True when a view ray lands on the ground or the sky wall, so no bare background shows. */
function rayIsCovered(ray: ReturnType<typeof viewRay>): boolean {
  const toWall = ray.dirZ < 0 ? (SKY_WALL_Z - ray.z) / ray.dirZ : Number.POSITIVE_INFINITY;
  const toGround = ray.dirY < 0 ? -ray.y / ray.dirY : Number.POSITIVE_INFINITY;
  if (toGround < toWall) {
    const x = ray.x + ray.dirX * toGround;
    const z = ray.z + ray.dirZ * toGround;
    return (
      Math.abs(x) <= GROUND_WIDTH / 2 && z <= GROUND_FRONT_Z && z >= GROUND_FRONT_Z - GROUND_DEPTH
    );
  }
  const x = ray.x + ray.dirX * toWall;
  const y = ray.y + ray.dirY * toWall;
  return Math.abs(x) <= SKY_WALL_WIDTH / 2 && y >= 0 && y <= SKY_WALL_HEIGHT;
}

describe('the view of an arena', () => {
  it.each(VIEWPORTS)('shows no bare background at any camera pose, %i by %i', (width, height) => {
    const safe = safeFrameFor(width, height, true);
    const aspect = width / height;
    for (const first of SPOTS) {
      for (const second of SPOTS) {
        const subjects = new FrameSubjects();
        subjects.addFighter(worldToSceneX(first[0]), worldToSceneZ(first[1]));
        subjects.addFighter(worldToSceneX(second[0]), worldToSceneZ(second[1]));
        const pose = frameCamera(subjects, aspect, safe);
        for (const screenX of SCREEN_EDGES) {
          for (const screenY of SCREEN_EDGES) {
            expect(rayIsCovered(viewRay(pose, aspect, screenX, screenY))).toBe(true);
          }
        }
      }
    }
  });

  it('shows both far corners of the floor when the fighters stand in them', () => {
    const subjects = new FrameSubjects();
    subjects.addFighter(-FLOOR_HALF_X, -FLOOR_HALF_Z);
    subjects.addFighter(FLOOR_HALF_X, FLOOR_HALF_Z);
    const pose = frameCamera(subjects, 16 / 9, safeFrameFor(1280, 720, false));
    for (const [x, z] of [
      [-FLOOR_HALF_X, -FLOOR_HALF_Z],
      [FLOOR_HALF_X, FLOOR_HALF_Z],
    ] as const) {
      const seen = projectPoint(pose, x, 0, z, 16 / 9);
      expect(Math.abs(seen.x)).toBeLessThan(1);
      expect(Math.abs(seen.y)).toBeLessThan(1);
    }
  });
});

describe('the crowd of each arena', () => {
  it.each(RECIPES.map((recipe, index) => [index, recipe] as const))(
    'seats nobody on the fighting floor or just beside it, arena %i',
    (_index, recipe) => {
      if (recipe.crowd === null) return;
      const layout = arenaCrowd(recipe.crowd);
      const total = layout.rows * layout.perRow + (layout.wings?.seats ?? 0);
      let onSides = 0;
      for (let seat = 0; seat < total; seat++) {
        const spot = seatAt(seat, layout);
        const nearFloorX = Math.abs(spot.x) < FLOOR_HALF_X + FLOOR_CLEARANCE;
        const nearFloorZ = spot.z > -FLOOR_HALF_Z - FLOOR_CLEARANCE;
        expect(nearFloorX && nearFloorZ).toBe(false);
        if (Math.abs(spot.x) > FLOOR_HALF_X && spot.z > -FLOOR_HALF_Z) onSides += 1;
      }
      expect(onSides).toBeGreaterThan(0);
    },
  );

  it('moves the backdrop clear behind the floor', () => {
    expect(BACKDROP_SHIFT).toBeLessThanOrEqual(-2);
  });
});
