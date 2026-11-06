import { describe, expect, it } from 'vitest';
import {
  CHEER_MAX,
  CROWD_SEATS,
  type CrowdLayout,
  crowdHop,
  crowdLook,
  DEFAULT_CROWD,
  decayCheer,
  RESTING_CROWD,
  seatAt,
} from '../../src/render/crowd';
import { CAMERA_FOV_DEGREES, frameCamera } from '../../src/render/viewMath';

const SEATS = CROWD_SEATS;
const HALF_TURN_DEGREES = 180;
const MIN_TONES = 6;
const MIN_SHIRT_TOTAL = 7;
const ASPECTS: readonly number[] = [0.46, 1, 1.33, 1.78, 2.16, 2.33, 3];
/** Fighter positions in world units: both walls, close at a wall, close in the middle. */
const FIGHTER_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 1600],
  [0, 110],
  [1490, 1600],
  [745, 855],
];

/** Half the width the camera sees at a depth behind the fighters, in scene units. */
function visibleHalfWidth(distance: number, depth: number, aspect: number): number {
  const halfAngle = (CAMERA_FOV_DEGREES * Math.PI) / (2 * HALF_TURN_DEGREES);
  return (distance + depth) * Math.tan(halfAngle) * aspect;
}

describe('crowdHop', () => {
  it('never pushes anyone below their seat', () => {
    for (let seat = 0; seat < SEATS; seat++) {
      for (let clock = 0; clock < 300; clock += 7) {
        expect(crowdHop(seat, clock, 0, false)).toBeGreaterThanOrEqual(0);
        expect(crowdHop(seat, clock, CHEER_MAX, false)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('hops higher when the crowd is cheering', () => {
    const highest = (cheer: number): number =>
      Math.max(...Array.from({ length: 200 }, (_, clock) => crowdHop(5, clock, cheer, false)));
    expect(highest(CHEER_MAX)).toBeGreaterThan(highest(RESTING_CROWD) * 2);
  });

  it('runs as a wave: neighbours are out of step', () => {
    expect(crowdHop(0, 40, 0, false)).not.toBeCloseTo(crowdHop(9, 40, 0, false));
  });

  it('holds still under reduced motion', () => {
    expect(crowdHop(3, 40, CHEER_MAX, true)).toBe(0);
  });

  it('is deterministic', () => {
    expect(crowdHop(3, 40, 0.5, false)).toBe(crowdHop(3, 40, 0.5, false));
  });
});

describe('decayCheer', () => {
  it('fades toward rest without going below it', () => {
    const faded = decayCheer(CHEER_MAX, 10);
    expect(faded).toBeLessThan(CHEER_MAX);
    expect(decayCheer(faded, 100000)).toBe(RESTING_CROWD);
  });
});

describe('crowdLook', () => {
  const looks = Array.from({ length: SEATS }, (_, seat) => crowdLook(seat));
  const tones = [...new Set(looks.map((look) => look.skin))];

  it('has a range of skin tones and shirts', () => {
    expect(tones.length).toBeGreaterThanOrEqual(MIN_TONES);
    expect(new Set(looks.map((look) => look.shirt)).size).toBeGreaterThanOrEqual(MIN_SHIRT_TOTAL);
  });

  it.each(tones)('puts skin tone %i in more than one shirt', (tone) => {
    const shirts = looks.filter((look) => look.skin === tone).map((look) => look.shirt);
    expect(new Set(shirts).size).toBeGreaterThan(1);
  });

  it('puts every skin tone in every shirt', () => {
    const pairs = new Set(looks.map((look) => `${look.skin}:${look.shirt}`));
    expect(pairs.size).toBe(tones.length * new Set(looks.map((look) => look.shirt)).size);
  });
});

describe('seatAt', () => {
  it.each(ASPECTS)('fills the widest view at aspect %d with seats', (aspect) => {
    const seats = Array.from({ length: SEATS }, (_, seat) => seatAt(seat));
    const backZ = Math.min(...seats.map((seat) => seat.z));
    const frontZ = Math.max(...seats.map((seat) => seat.z));
    const row = seats.filter((seat) => seat.z === frontZ).map((seat) => seat.x);
    for (const [first, second] of FIGHTER_SPOTS) {
      const frame = frameCamera(first, second, aspect);
      const half = visibleHalfWidth(frame.distance, -frontZ, aspect);
      expect(Math.min(...row)).toBeLessThanOrEqual(frame.centerX - half);
      expect(Math.max(...row)).toBeGreaterThanOrEqual(frame.centerX + half);
    }
    expect(backZ).toBeLessThan(frontZ);
  });
});

describe('a crowd with its own layout', () => {
  const tiers: CrowdLayout = {
    ...DEFAULT_CROWD,
    rows: 4,
    perRow: 10,
    baseY: 0.5,
    rowRise: 0.4,
    shirts: [0x111111],
  };

  it('seats each row higher and further back than the one in front', () => {
    const first = seatAt(0, tiers);
    const back = seatAt(30, tiers);
    expect(back.z).toBeLessThan(first.z);
    expect(back.y).toBeGreaterThan(first.y);
    expect(first.y).toBeGreaterThanOrEqual(tiers.baseY - 0.2);
  });

  it('dresses them from its own list', () => {
    expect(crowdLook(7, tiers.shirts).shirt).toBe(0x111111);
  });

  it('has no hop under reduced motion, at any row width', () => {
    expect(crowdHop(25, 100, CHEER_MAX, true, tiers.perRow)).toBe(0);
  });
});
