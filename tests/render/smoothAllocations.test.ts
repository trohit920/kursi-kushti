import { describe, expect, it } from 'vitest';
import { MATCH_TYPES } from '../../src/core/matchTypes';
import { ARENA_FLOOR_MAPS, mapsForArena } from '../../src/render/arenaMaps';
import { ASSEMBLY_HALL } from '../../src/render/arenas/assemblyHall';
import { COUNTING_HALL } from '../../src/render/arenas/countingHall';
import { DEBATE_STUDIO } from '../../src/render/arenas/debateStudio';
import { MONSOON_STAGE } from '../../src/render/arenas/monsoonStage';
import { PACKED_RALLY } from '../../src/render/arenas/packedRally';
import { RALLY_GROUND } from '../../src/render/arenas/rallyGround';
import {
  type CameraPose,
  cameraPosition,
  FrameSubjects,
  frameCamera,
} from '../../src/render/cameraFraming';
import { interpolatePosition } from '../../src/render/viewMath';
import { blankHudModel } from '../../src/ui/hudModel';

const SAFE = { top: 0.2, bottom: 0.03, left: 0.04, right: 0.04 };
const ASPECT = 16 / 9;

/** Two fighters a little apart. */
function subjects(): FrameSubjects {
  const framed = new FrameSubjects();
  framed.addFighter(-2, 0);
  framed.addFighter(2, 1);
  return framed;
}

describe('frame paths that reuse their answers', () => {
  it('writes the framing into the pose it is given, the same as a fresh answer', () => {
    const out: CameraPose = { yaw: 9, side: 9, rise: 9, back: 9 };
    const answer = frameCamera(subjects(), ASPECT, SAFE, out);
    expect(answer).toBe(out);
    expect(out).toEqual(frameCamera(subjects(), ASPECT, SAFE));
  });

  it('writes the camera position into the object it is given', () => {
    const pose = frameCamera(subjects(), ASPECT, SAFE);
    const out = { x: 0, y: 0, z: 0 };
    expect(cameraPosition(pose, out)).toBe(out);
    expect(out).toEqual(cameraPosition(pose));
  });

  it('writes an interpolated position into the object it is given, and still snaps a teleport', () => {
    const out = { x: 0, y: 0, z: 0 };
    const from = { x: 0, y: 0, z: 0 };
    expect(interpolatePosition(from, { x: 10, y: 0, z: 0 }, 0.5, out)).toBe(out);
    expect(out.x).toBe(5);
    interpolatePosition(from, { x: 100_000, y: 0, z: 0 }, 0.5, out);
    expect(out.x).toBe(100_000);
  });

  it('starts a reusable HUD model blank', () => {
    const model = blankHudModel();
    expect(model.fighters).toHaveLength(2);
    expect(model.fighters[0]).not.toBe(model.fighters[1]);
    expect(model.timerSeconds).toBe(0);
  });
});

describe('maps painted ahead of a match', () => {
  it.each([
    ['rallyGround', RALLY_GROUND],
    ['packedRally', PACKED_RALLY],
    ['countingHall', COUNTING_HALL],
    ['monsoonStage', MONSOON_STAGE],
    ['assemblyHall', ASSEMBLY_HALL],
    ['debateStudio', DEBATE_STUDIO],
  ] as const)('names the floor %s really uses', (id, recipe) => {
    expect(ARENA_FLOOR_MAPS[id]).toBe(recipe.floorLook);
  });

  it('asks for the floor at the tier size and set pieces no larger than 512', () => {
    const maps = mapsForArena('rallyGround', 1024);
    expect(maps).toContainEqual({ kind: 'boards', size: 1024 });
    expect(maps).toContainEqual({ kind: 'wood', size: 512 });
    expect(mapsForArena('rallyGround', 256)).toContainEqual({ kind: 'wood', size: 256 });
  });

  it('covers every arena a match type can use', () => {
    for (const { arena } of Object.values(MATCH_TYPES)) {
      expect(ARENA_FLOOR_MAPS[arena]).toBeDefined();
    }
  });
});
