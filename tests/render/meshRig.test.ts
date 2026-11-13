import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getFighterDef } from '../../src/core/data/fighters';
import type { AnimationFrame } from '../../src/render/animations';
import { avatarOf } from '../../src/render/avatarCatalog';
import type { AvatarAsset } from '../../src/render/avatarLoader';
import { FIGHTER_TOP } from '../../src/render/cameraFraming';
import { createFighterRig } from '../../src/render/fighterRigs';
import { standingHeight } from '../../src/render/figureHeight';
import { AVATAR_BODY_TURN, createMeshRig, MESH_FLASH_GAIN } from '../../src/render/meshRig';
import type { JointAngles } from '../../src/render/poses';
import { createRig } from '../../src/render/rig';
import { SHARED_TEXTURE_KEY } from '../../src/render/surfaceTextures';
import { fighterOf } from '../core/helpers';
import { animate } from './animate';

const MODEL_IDS = ['mody', 'kejri'] as const;
/** Same share of the budget as a built figure: two of these, an arena and effects under 150 calls. */
const MAX_RIG_DRAW_CALLS = 34;
const MAX_SILHOUETTE_BONES = 12;
const QUARTER_TURN = Math.PI / 2;
/** How far the lowest skinned point of a standing model may be from the floor, as a share of height. */
const FLOOR_SLACK = 0.05;

/** A stand-in model: a dense front-facing sheet the size of a pilot model, standing on y = 0. */
function fakeAsset(): AvatarAsset {
  const geometry = new THREE.PlaneGeometry(0.6, 0.92, 30, 46);
  geometry.translate(0, 0.46, 0);
  const map = new THREE.Texture();
  map.userData[SHARED_TEXTURE_KEY] = true;
  return { geometry, material: new THREE.MeshStandardMaterial({ map }) };
}

/** Builds a model rig for a roster fighter from the stand-in model. */
function meshRigOf(id: string, asset: AvatarAsset = fakeAsset()) {
  const entry = avatarOf(id);
  if (entry === null) throw new Error(`no model entry for ${id}`);
  return createMeshRig(asset, entry, getFighterDef(id).visual);
}

/** The idle frame of a fighter. */
function idleFrame(id: string): AnimationFrame {
  return animate(fighterOf(id, 800, 1), 0);
}

/** The skinned mesh of a rig. */
function skinnedOf(root: THREE.Object3D): THREE.SkinnedMesh {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) found = node;
  });
  if (found === null) throw new Error('no skinned mesh');
  return found;
}

/** Lowest and highest y of the posed model, in the rig's space. */
function posedHeights(root: THREE.Object3D): [number, number] {
  root.updateMatrixWorld(true);
  const mesh = skinnedOf(root);
  mesh.skeleton.update();
  const point = new THREE.Vector3();
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += 1) {
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
    low = Math.min(low, point.y);
    high = Math.max(high, point.y);
  }
  return [low, high];
}

describe('createMeshRig', () => {
  it.each(MODEL_IDS)('draws %s in one call, well within the budget', (id) => {
    const rig = meshRigOf(id);
    rig.applyFrame(idleFrame(id), 0);
    let calls = 0;
    rig.root.traverseVisible((node) => {
      if (node instanceof THREE.Mesh) calls += 1;
    });
    expect(calls).toBeLessThanOrEqual(MAX_RIG_DRAW_CALLS);
    expect(calls).toBe(1);
    rig.dispose();
  });

  it.each(MODEL_IDS)('keeps the silhouette of %s small, on joints of its own body', (id) => {
    const rig = meshRigOf(id);
    expect(rig.silhouette.length).toBeLessThanOrEqual(MAX_SILHOUETTE_BONES);
    for (const bone of rig.silhouette) {
      let top = bone.joint;
      while (top.parent !== null) top = top.parent;
      expect(top).toBe(rig.root);
      expect(Math.min(...bone.radii)).toBeGreaterThan(0);
    }
    rig.dispose();
  });

  it.each(MODEL_IDS)(
    'stands %s on the floor, under the framing top, at its figure height',
    (id) => {
      const rig = meshRigOf(id);
      const height = standingHeight(getFighterDef(id).visual);
      rig.applyFrame(idleFrame(id), 0);
      const [low, high] = posedHeights(rig.root);
      expect(Math.abs(low)).toBeLessThan(height * FLOOR_SLACK);
      expect(high).toBeLessThanOrEqual(FIGHTER_TOP);
      rig.dispose();
    },
  );

  it('brings the fist forward on a punch', () => {
    const rig = meshRigOf('mody');
    const fistZ = (frame: AnimationFrame): number => {
      rig.applyFrame(frame, 0);
      rig.root.updateMatrixWorld(true);
      return rig.rightHand.getWorldPosition(new THREE.Vector3()).z;
    };
    const rest = fistZ(idleFrame('mody'));
    const attack = {
      moveId: 'punch',
      frame: 6,
      hasHit: false,
      brokeGuard: false,
      connected: false,
      dirX: 1000,
      dirZ: 0,
    };
    const punch = fistZ(animate({ ...fighterOf('mody', 800, 1), action: 'attack', attack }, 0));
    expect(punch).toBeGreaterThan(rest);
    rig.dispose();
  });

  it('hangs an arm straight down at zero spread, whatever the rest pose', () => {
    const rig = meshRigOf('kejri');
    const still = Object.fromEntries(
      Object.keys(idleFrame('kejri').pose).map((key) => [key, 0]),
    ) as unknown as JointAngles;
    rig.applyFrame({ ...idleFrame('kejri'), pose: still }, 0);
    rig.root.updateMatrixWorld(true);
    const shoulder = rig.rightHand.parent?.parent?.getWorldPosition(new THREE.Vector3());
    const hand = rig.rightHand.getWorldPosition(new THREE.Vector3());
    const extra = avatarOf('kejri')?.landmarks.armSpreadExtra ?? 0;
    const along = hand.sub(shoulder ?? new THREE.Vector3());
    expect(Math.atan2(-along.x, -along.y)).toBeCloseTo(extra, 2);
    rig.dispose();
  });

  it('turns a side-on body partly toward the viewer, without going past the limit', () => {
    const rig = meshRigOf('mody');
    rig.applyFrame(idleFrame('mody'), 0);
    rig.faceViewer(QUARTER_TURN);
    const turn = rig.root.children[0];
    expect(turn?.rotation.y).toBeCloseTo(-AVATAR_BODY_TURN);
    rig.faceViewer(0);
    expect(turn?.rotation.y).toBeCloseTo(0);
    rig.dispose();
  });

  it('flashes when hit, glowing through its own colours and staying opaque', () => {
    const asset = fakeAsset();
    const rig = meshRigOf('mody', asset);
    rig.setFlash(0.7);
    const material = skinnedOf(rig.root).material as THREE.MeshStandardMaterial;
    expect(material.emissiveIntensity).toBeCloseTo(0.7 * MESH_FLASH_GAIN);
    expect(material.emissiveMap).toBe(asset.material.map);
    expect(material.transparent).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.depthWrite).toBe(true);
    rig.setFlash(0);
    expect(material.emissiveIntensity).toBe(0);
    rig.dispose();
  });

  it('throws the punching arm out further than its own length', () => {
    const rig = meshRigOf('mody');
    const attack = {
      moveId: 'punch',
      frame: 6,
      hasHit: false,
      brokeGuard: false,
      connected: false,
      dirX: 1000,
      dirZ: 0,
    };
    rig.applyFrame(animate({ ...fighterOf('mody', 800, 1), action: 'attack', attack }, 0), 0);
    rig.root.updateMatrixWorld(true);
    const elbow = rig.rightHand.parent as THREE.Object3D;
    const shoulder = elbow.parent as THREE.Object3D;
    const reach = rig.rightHand
      .getWorldPosition(new THREE.Vector3())
      .distanceTo(shoulder.getWorldPosition(new THREE.Vector3()));
    const restLength = elbow.position.length() + Math.abs(rig.rightHand.position.y);
    expect(reach).toBeGreaterThan(restLength * 1.15);
    rig.dispose();
  });

  it('frees its own parts but keeps the shared texture for the next match', () => {
    const asset = fakeAsset();
    let mapDisposed = false;
    asset.material.map?.addEventListener('dispose', () => {
      mapDisposed = true;
    });
    meshRigOf('mody', asset).dispose();
    expect(mapDisposed).toBe(false);
  });
});

describe('createFighterRig', () => {
  it.each(['mody', 'rahool'])('draws %s as its built figure while no model has loaded', (id) => {
    const rig = createFighterRig(id, getFighterDef(id).visual);
    let skinned = 0;
    rig.root.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) skinned += 1;
    });
    expect(skinned).toBe(0);
    rig.dispose();
  });
});

describe('standingHeight', () => {
  it.each(['mody', 'kejri', 'rahool', 'tez', 'anna'])(
    'matches the built figure of %s standing straight, to the top of the head',
    (id) => {
      const visual = getFighterDef(id).visual;
      const rig = createRig(visual);
      const frame = idleFrame(id);
      const still = Object.fromEntries(
        Object.keys(frame.pose).map((key) => [key, 0]),
      ) as unknown as JointAngles;
      rig.applyFrame({ ...frame, pose: still }, 0);
      rig.root.updateMatrixWorld(true);
      const box = new THREE.Box3();
      rig.root.traverseVisible((node) => {
        if (node instanceof THREE.Mesh) box.expandByObject(node);
      });
      expect(standingHeight(visual) / box.max.y).toBeGreaterThan(0.9);
      expect(standingHeight(visual) / box.max.y).toBeLessThan(1.1);
      rig.dispose();
    },
  );
});
