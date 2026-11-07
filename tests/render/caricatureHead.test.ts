import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getFighterDef } from '../../src/core/data/fighters';
import type { FaceSculpt } from '../../src/core/faceTypes';
import type { FighterVisual } from '../../src/core/types';
import { createFaceSurface } from '../../src/render/faceSurface';
import { FINISH_ATTRIBUTE, SCATTER_ATTRIBUTE } from '../../src/render/figureMaterial';
import { buildHead } from '../../src/render/rigHead';
import { createMaterials } from '../../src/render/rigParts';

const PILOTS: readonly string[] = ['mody', 'kejri'];
const RADIUS = 0.5;
/** Two heads, drawn again for the shadow pass, have to fit in what a match has left of 150k. */
const MAX_HEAD_TRIANGLES = 8000;
/** A head stays one lit mesh and one mesh of small features. */
const MAX_HEAD_MESHES = 2;
/** Nothing of a head, hair and beard included, should stand further out than this many radii. */
const MAX_REACH_RADII = 2.2;
const HUNDRED = 100;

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
  it.each(PILOTS)('builds %s with finite positions and normals, all within reach', (id) => {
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

  it.each(PILOTS)('keeps %s to the head budget', (id) => {
    const meshes = meshesOf(visualOf(id));
    expect(meshes.length).toBeLessThanOrEqual(MAX_HEAD_MESHES);
    const total = meshes.reduce((sum, mesh) => sum + trianglesOf(mesh), 0);
    expect(total).toBeLessThanOrEqual(MAX_HEAD_TRIANGLES);
  });

  it.each(PILOTS)('builds %s the same every time', (id) => {
    const positionsOf = () =>
      meshesOf(visualOf(id)).map((mesh) =>
        Array.from(mesh.geometry.getAttribute('position').array),
      );
    expect(positionsOf()).toEqual(positionsOf());
  });

  it.each(PILOTS)('scales %s with the head radius', (id) => {
    const sizeOf = (radius: number) => {
      const box = new THREE.Box3();
      for (const mesh of meshesOf(visualOf(id), radius)) box.expandByObject(mesh);
      return box.getSize(new THREE.Vector3()).y;
    };
    expect(sizeOf(1)).toBeCloseTo(sizeOf(RADIUS) * 2, 5);
  });

  it.each(PILOTS)('mixes skin and hair finishes across the lit shell of %s', (id) => {
    const [lit] = meshesOf(visualOf(id));
    const scatter = lit?.geometry.getAttribute(SCATTER_ATTRIBUTE);
    expect(lit?.geometry.getAttribute(FINISH_ATTRIBUTE)).toBeDefined();
    const values = Array.from(scatter?.array ?? []);
    expect(values.reduce((a, b) => Math.max(a, b), 0)).toBe(1);
    expect(values.reduce((a, b) => Math.min(a, b), 1)).toBe(0);
  });

  it('leaves a fighter without face data on the old sphere head', () => {
    const { visual } = getFighterDef('rahool');
    expect(visual.face).toBeUndefined();
    const lit = meshesOf(visual)[0];
    expect(lit).toBeDefined();
    const box = new THREE.Box3().setFromObject(lit as THREE.Mesh);
    expect(box.max.z).toBeGreaterThan(RADIUS * 0.9);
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
