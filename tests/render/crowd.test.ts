import { describe, expect, it } from 'vitest';
import {
  CHEER_MAX,
  CROWD_SEATS,
  type CrowdLayout,
  crowdFillOrder,
  crowdHop,
  crowdLook,
  DEFAULT_CROWD,
  decayCheer,
  RESTING_CROWD,
  seatAt,
} from '../../src/render/crowd';

const SEATS = CROWD_SEATS;
const MIN_TONES = 6;
const MIN_SHIRT_TOTAL = 7;

describe('crowdFillOrder', () => {
  it('uses every seat once', () => {
    const order = crowdFillOrder(SEATS);
    expect(new Set(order).size).toBe(SEATS);
    expect(Math.max(...order)).toBe(SEATS - 1);
  });

  it.each([0.45, 0.7])('spreads a %d share of the seats evenly, with no bald patch', (density) => {
    const shown = crowdFillOrder(SEATS)
      .slice(0, Math.round(SEATS * density))
      .sort((a, b) => a - b);
    const widestGap = Math.max(...shown.slice(1).map((seat, i) => seat - (shown[i] ?? 0)));
    expect(widestGap).toBeLessThanOrEqual(Math.ceil(2 / density));
  });

  it('copes with no seats', () => {
    expect(crowdFillOrder(0)).toEqual([]);
  });
});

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

describe('side wings', () => {
  const wings: CrowdLayout = {
    ...DEFAULT_CROWD,
    wings: {
      seats: 40,
      perRow: 10,
      nearX: 10,
      rowDepth: 0.5,
      rowRise: 0.2,
      startZ: -4,
      stepZ: 0.8,
    },
  };

  it('leaves the seats of the main block where they were', () => {
    expect(seatAt(3, wings)).toEqual(seatAt(3, DEFAULT_CROWD));
  });

  it('seats the rest down both sides, a row further out and higher each time', () => {
    const main = wings.rows * wings.perRow;
    const front = seatAt(main, wings);
    const across = seatAt(main + 1, wings);
    const back = seatAt(main + 20, wings);
    expect(Math.abs(front.x)).toBeCloseTo(10, 0);
    expect(Math.sign(across.x)).toBe(-Math.sign(front.x));
    expect(Math.abs(back.x)).toBeGreaterThan(Math.abs(front.x));
    expect(back.y).toBeGreaterThan(front.y);
    const zs = Array.from({ length: 40 }, (_, seat) => seatAt(main + seat, wings).z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(3);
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
