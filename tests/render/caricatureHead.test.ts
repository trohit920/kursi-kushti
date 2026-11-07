import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import type { FaceSculpt } from '../../src/core/faceTypes';
import type { FighterVisual } from '../../src/core/types';
import { buildBeard } from '../../src/render/faceHair';
import { createFaceSurface } from '../../src/render/faceSurface';
import { FINISH_ATTRIBUTE, SCATTER_ATTRIBUTE } from '../../src/render/figureMaterial';
import { buildNextHeadStep } from '../../src/render/rigFace';
import { buildHead } from '../../src/render/rigHead';
import { createMaterials } from '../../src/render/rigParts';

const LEADERS: readonly string[] = Object.values(FIGHTERS)
  .filter((def) => def.visual.face !== undefined)
  .map((def) => def.id);
const LEADER_COUNT = 13;
const RADIUS = 0.5;
/** Two heads, drawn again for the shadow pass, have to fit in what a match has left of 150k. */
const MAX_HEAD_TRIANGLES = 8000;
/** A head stays one lit mesh and one mesh of small features. */
const MAX_HEAD_MESHES = 2;
/** Nothing of a head, hair and beard included, should stand further out than this many radii. */
const MAX_REACH_RADII = 2.2;
const HUNDRED = 100;
const MIN_HEAD_STEPS = 4;
/** Where a capped head is looked at from, in radians, and how red the first thing seen must be. */
const CAP_CHECK_YAW_STEP = 0.2;
const CAP_CHECK_PITCHES: readonly number[] = [1.05, 1.2, 1.4];
const CAP_CHECK_FROM = 4;
const CAP_RED_OVER_GREEN = 3;
/** Least a beard stands off the skin anywhere, in head radii. */
const LEAST_BEARD_CLEARANCE = 0.01;
/** The radius of a head at 100 percent, in scene units. */
const HEAD_BASE_RADIUS = 0.46;

/** The visual of a pilot. */
function visualOf(id: string): FighterVisual {
  return getFighterDef(id).visual;
}

/** The face of a pilot. */
function faceOf(id: string): FaceSculpt {
  const { face } = visualOf(id);
  if (face === undefined) throw new Error(`${id} has no face data`);
  return face;
}

/** The meshes of a built head. */
function meshesOf(visual: FighterVisual, radius = RADIUS): THREE.Mesh[] {
  const head = buildHead(visual, radius, createMaterials(visual.palette.skin));
  const meshes: THREE.Mesh[] = [];
  head.traverse((node) => {
    if (node instanceof THREE.Mesh) meshes.push(node);
  });
  return meshes;
}

/** Triangles of a mesh. */
function trianglesOf(mesh: THREE.Mesh): number {
  const { index } = mesh.geometry;
  return (index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
}

describe('sculpted head geometry', () => {
  it('covers every leader', () => {
    expect(LEADERS.length).toBe(LEADER_COUNT);
  });

  it.each(LEADERS)('builds %s with finite positions and normals, all within reach', (id) => {
    for (const mesh of meshesOf(visualOf(id))) {
      const positions = mesh.geometry.getAttribute('position');
      const normals = mesh.geometry.getAttribute('normal');
      const point = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i);
        expect(Number.isFinite(point.length())).toBe(true);
        expect(point.length()).toBeLessThan(RADIUS * MAX_REACH_RADII);
        point.fromBufferAttribute(normals, i);
        expect(Number.isFinite(point.length())).toBe(true);
      }
    }
  });

  it.each(LEADERS)('keeps %s to the head budget', (id) => {
    const meshes = meshesOf(visualOf(id));
    expect(meshes.length).toBeLessThanOrEqual(MAX_HEAD_MESHES);
    const total = meshes.reduce((sum, mesh) => sum + trianglesOf(mesh), 0);
    expect(total).toBeLessThanOrEqual(MAX_HEAD_TRIANGLES);
  });

  it.each(LEADERS)('builds %s the same every time', (id) => {
    const positionsOf = () =>
      meshesOf(visualOf(id)).map((mesh) =>
        Array.from(mesh.geometry.getAttribute('position').array),
      );
    expect(positionsOf()).toEqual(positionsOf());
  });

  it.each(LEADERS)('scales %s with the head radius', (id) => {
    const sizeOf = (radius: number) => {
      const box = new THREE.Box3();
      for (const mesh of meshesOf(visualOf(id), radius)) box.expandByObject(mesh);
      return box.getSize(new THREE.Vector3()).y;
    };
    expect(sizeOf(1)).toBeCloseTo(sizeOf(RADIUS) * 2, 5);
  });

  it.each(LEADERS)('mixes skin and hair finishes across the lit shell of %s', (id) => {
    const [lit] = meshesOf(visualOf(id));
    const scatter = lit?.geometry.getAttribute(SCATTER_ATTRIBUTE);
    expect(lit?.geometry.getAttribute(FINISH_ATTRIBUTE)).toBeDefined();
    const values = Array.from(scatter?.array ?? []);
    expect(values.reduce((a, b) => Math.max(a, b), 0)).toBe(1);
    expect(values.reduce((a, b) => Math.min(a, b), 1)).toBe(0);
  });

  it('leaves a fighter without face data on the old sphere head', () => {
    const { visual } = getFighterDef('cockroach');
    expect(visual.face).toBeUndefined();
    const lit = meshesOf(visual)[0];
    expect(lit).toBeDefined();
    const box = new THREE.Box3().setFromObject(lit as THREE.Mesh);
    expect(box.max.z).toBeGreaterThan(RADIUS * 0.9);
  });
});

/** Measures of a built face, in head radii, as a portrait artist would take them. */
function measure(face: FaceSculpt): { width: number; height: number; forehead: number } {
  const surface = createFaceSurface(face);
  let halfWidth = 0;
  for (let rise = -0.7; rise <= 0.4; rise += 0.05) {
    const out = surface.skinRadius(1, rise, 0) / Math.hypot(1, rise);
    halfWidth = Math.max(halfWidth, out);
  }
  let chin = 0;
  for (let pitch = -1.5; pitch <= -0.5; pitch += 0.02) {
    chin = Math.min(
      chin,
      surface.skinRadius(0, Math.sin(pitch), Math.cos(pitch)) * Math.sin(pitch),
    );
  }
  const line = (face.hair.hairline.find(([yaw]) => yaw === 0)?.[1] ?? 0) / HUNDRED;
  const hairlineY = surface.skinRadius(0, Math.sin(line), Math.cos(line)) * Math.sin(line);
  const browY = face.brow.y / HUNDRED;
  const height = hairlineY - chin;
  return { width: halfWidth * 2, height, forehead: (hairlineY - browY) / height };
}

describe('built to the studied proportions', () => {
  /** Measured from the study: face height over width, about 1.27 for both before any exaggeration. */
  it('gives Mody a face no rounder than the study', () => {
    const { width, height } = measure(faceOf('mody'));
    expect(height / width).toBeGreaterThanOrEqual(1.2);
    expect(height / width).toBeLessThanOrEqual(1.4);
  });

  it('draws Kejri narrower than Mody and not frail, with a face long enough to read as lean', () => {
    const kejri = measure(faceOf('kejri'));
    expect(kejri.height / kejri.width).toBeGreaterThanOrEqual(1.2);
    expect(kejri.width).toBeLessThan(measure(faceOf('mody')).width);
    expect(kejri.width).toBeGreaterThan(measure(faceOf('mody')).width * 0.8);
  });

  it('keeps the high forehead of Mody, over a third of the face', () => {
    expect(measure(faceOf('mody')).forehead).toBeGreaterThanOrEqual(0.33);
  });

  it.each(LEADERS)('keeps the eyes of %s small and narrow against the face', (id) => {
    const face = faceOf(id);
    const { width } = measure(face);
    expect((face.eye.width * 2) / HUNDRED / width).toBeLessThanOrEqual(0.2);
    expect(face.eye.open / face.eye.width).toBeLessThanOrEqual(0.5);
  });

  it('builds a head the same in short steps as all at once', () => {
    const { face, palette } = visualOf('anna');
    if (face === undefined) throw new Error('anna has no face data');
    const stepped = { ...face };
    let steps = 0;
    while (buildNextHeadStep(stepped, palette)) steps += 1;
    expect(steps).toBeGreaterThanOrEqual(MIN_HEAD_STEPS);
    const positionsOf = (one: FaceSculpt) =>
      meshesOf({ ...visualOf('anna'), face: one } as FighterVisual).map((mesh) =>
        Array.from(mesh.geometry.getAttribute('position').array),
      );
    expect(positionsOf(stepped)).toEqual(positionsOf({ ...face }));
  });

  it('shows only cap, and no hair through it, all round the top of a capped head', () => {
    const [lit] = meshesOf(visualOf('akhil'), 1);
    if (lit === undefined) throw new Error('no lit mesh');
    const colors = lit.geometry.getAttribute('color');
    const ray = new THREE.Raycaster();
    const seenFrom = new THREE.Vector3();
    for (let yaw = -Math.PI; yaw < Math.PI; yaw += CAP_CHECK_YAW_STEP) {
      for (const pitch of CAP_CHECK_PITCHES) {
        seenFrom.set(
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(yaw) * Math.cos(pitch),
        );
        ray.set(seenFrom.clone().multiplyScalar(CAP_CHECK_FROM), seenFrom.clone().negate());
        const [hit] = ray.intersectObject(lit);
        const vertex = hit?.face?.a ?? 0;
        const red = colors.getX(vertex);
        const green = colors.getY(vertex);
        expect(red, `yaw ${yaw} pitch ${pitch}`).toBeGreaterThan(green * CAP_RED_OVER_GREEN);
      }
    }
  });

  it.each(['mody', 'shaw', 'ribbon', 'tez'])(
    'stands the beard of %s clear of the skin everywhere, so no facet saws through its edge',
    (id) => {
      const face = faceOf(id);
      const surface = createFaceSurface(face);
      const beard = buildBeard(surface, face, visualOf(id).palette);
      const positions = beard?.getAttribute('position');
      if (positions === undefined) throw new Error(`${id} has no beard`);
      const point = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i);
        const skin = surface.skinRadius(point.x, point.y, point.z);
        expect(point.length() - skin).toBeGreaterThanOrEqual(LEAST_BEARD_CLEARANCE);
      }
    },
  );

  it('frames Kejri in thin glasses and keeps his hair short', () => {
    const face = faceOf('kejri');
    expect(face.glasses?.frame ?? 0).toBeLessThanOrEqual(2);
    const surface = createFaceSurface(face);
    expect(surface.hairLift(0, 1, 0)).toBeLessThanOrEqual(0.14);
  });

  it('thins the hair of Mody at the crown, so the scalp shows through', () => {
    expect(faceOf('mody').hair.sparsePct).toBeGreaterThan(0);
    expect(faceOf('kejri').hair.sparsePct).toBe(0);
  });

  it.each(LEADERS)('sets %s a natural head on the body, no bobblehead', (id) => {
    const visual = visualOf(id);
    const radius = (HEAD_BASE_RADIUS * visual.headScalePct) / HUNDRED;
    const bodyHeight = (visual.torsoHeight + visual.legLength) / HUNDRED;
    expect(radius * 2.4).toBeLessThanOrEqual(bodyHeight * 0.65);
  });
});

describe('face surface', () => {
  /** How far the bare skin reaches at a height along a sideways ray, in head radii. */
  function reachAt(face: FaceSculpt, y: number): number {
    return createFaceSurface(face).skinRadius(1, y, 0.35);
  }

  it.each([-0.7, -0.45])('widens the jaw at height %f when the jaw measure grows', (y) => {
    const base = faceOf('mody');
    const wider = { ...base, jaw: { ...base.jaw, width: base.jaw.width + 20 } };
    expect(reachAt(wider, y)).toBeGreaterThan(reachAt(base, y));
  });

  it('moves the nose tip forward when the nose length grows', () => {
    const base = faceOf('mody');
    const longer = { ...base, nose: { ...base.nose, length: base.nose.length + 20 } };
    const tipY = base.nose.tipY / HUNDRED;
    expect(createFaceSurface(longer).noseFrontZ(0, tipY)).toBeGreaterThan(
      createFaceSurface(base).noseFrontZ(0, tipY),
    );
  });

  it.each(LEADERS)(
    'finds the same depth for skin and outer surface on the bare cheek of %s',
    (id) => {
      const surface = createFaceSurface(faceOf(id));
      const [x, y] = [0.3, -0.12];
      expect(surface.outerFrontZ(x, y)).toBeCloseTo(surface.noseFrontZ(x, y), 2);
    },
  );

  it('puts hair on the crown and bare skin on the cheek', () => {
    const surface = createFaceSurface(faceOf('kejri'));
    expect(surface.hairShare(0, 1, 0.1)).toBe(1);
    expect(surface.hairShare(0.5, -0.1, 0.8)).toBe(0);
  });

  it('grows a beard on the chin of the bearded face, leaving the lips clear', () => {
    const mody = faceOf('mody');
    const kejri = faceOf('kejri');
    expect(createFaceSurface(mody).beardShare(0, -0.95, 0.4)).toBe(1);
    expect(createFaceSurface(kejri).beardShare(0, -0.95, 0.4)).toBe(0);
    expect(createFaceSurface(mody).beardShare(0, mody.lips.y / HUNDRED, 0.8)).toBe(0);
  });

  it('answers every direction with a finite radius', () => {
    const surface = createFaceSurface(faceOf('kejri'));
    for (let yaw = -3; yaw <= 3; yaw += 0.5) {
      for (let pitch = -1.5; pitch <= 1.5; pitch += 0.5) {
        const radius = surface.skinRadius(
          Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(yaw) * Math.cos(pitch),
        );
        expect(Number.isFinite(radius)).toBe(true);
        expect(radius).toBeGreaterThan(0);
      }
    }
  });
});
