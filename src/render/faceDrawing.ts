/**
 * The cartoonist's two marks for a sculpted head, as code-built geometry: a tapered ribbon, which is an
 * ink line lying on the face, and a lens, a filled shape between two curves, which is an eye, a lip or a
 * brow. Both take points already placed on the surface and carry their own colours and finishes.
 */

import * as THREE from 'three';
import type { FaceSurface } from './faceSurface';
import { FINISH_ATTRIBUTE, FINISHES, type Finish, SCATTER_ATTRIBUTE } from './figureMaterial';

/** Half width and height of a crease on the face, at a strength of one. */
export const CREASE_WIDTH = 0.015;
export const CREASE_HEIGHT = 0.008;
const CREASE_DARK = 0.56;
const STROKE_STEPS = 6;
const STROKE_PROUD = 0.008;
/** A stroke's ends thin to this share rather than to nothing, so its triangles stay well shaped. */
const STROKE_LEAST = 0.05;
/** The centre of the head, for working out which way a line on the face looks. */
const OUTWARD_FROM: Point3 = [0, 0, -0.2];
const ITEM_3 = 3;
const ITEM_4 = 4;
const ITEM_2 = 2;
/** A ribbon's edges lean this much toward its outward side, which shades it as a rounded bead. */
const RIBBON_EDGE_LEAN = 0.55;
/** Texture coordinates per head radius, on a mesh that does not lay out its own. */
const UV_PER_UNIT = 2;

/** A point in head radii. */
export type Point3 = readonly [number, number, number];

/** Colour of a vertex in the renderer's working space. */
export type VertexColor = readonly [number, number, number];

/** Turns a hex colour into a vertex colour. */
export function toVertexColor(hex: number): VertexColor {
  const color = new THREE.Color(hex);
  return [color.r, color.g, color.b];
}

/** Mixes two vertex colours; share 0 gives the first. */
export function mixColor(from: VertexColor, to: VertexColor, share: number): VertexColor {
  return [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ];
}

/** Scales a vertex colour's brightness. */
export function shadeColor(color: VertexColor, factor: number): VertexColor {
  return [color[0] * factor, color[1] * factor, color[2] * factor];
}

/** Raw arrays of a mesh under construction. */
export interface MeshArrays {
  positions: number[];
  normals: number[];
  colors: number[];
  /** Roughness, metalness, weave and sheen, per vertex. */
  finishes: number[];
  scatters: number[];
  uvs: number[];
  indices: number[];
}

/** An empty set of mesh arrays. */
export function emptyArrays(): MeshArrays {
  return {
    positions: [],
    normals: [],
    colors: [],
    finishes: [],
    scatters: [],
    uvs: [],
    indices: [],
  };
}

/** Appends a vertex with one flat finish. */
export function pushVertex(
  mesh: MeshArrays,
  position: Point3,
  normal: Point3,
  color: VertexColor,
  finish: Finish,
  uv: readonly [number, number] = [position[0] * UV_PER_UNIT, position[1] * UV_PER_UNIT],
): void {
  const values = FINISHES[finish];
  mesh.positions.push(...position);
  mesh.normals.push(...normal);
  mesh.colors.push(...color);
  mesh.finishes.push(values.roughness, values.metalness, values.weave, values.sheen);
  mesh.scatters.push(values.scatter);
  mesh.uvs.push(uv[0], uv[1]);
}

/** Packs mesh arrays into a geometry the part builder can merge; normals come from the triangles if asked. */
export function toGeometry(mesh: MeshArrays, computeNormals: boolean): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const attribute = (values: number[], size: number) =>
    new THREE.BufferAttribute(new Float32Array(values), size);
  geometry.setAttribute('position', attribute(mesh.positions, ITEM_3));
  geometry.setAttribute('normal', attribute(mesh.normals, ITEM_3));
  geometry.setAttribute('uv', attribute(mesh.uvs, ITEM_2));
  geometry.setAttribute('color', attribute(mesh.colors, ITEM_3));
  geometry.setAttribute(FINISH_ATTRIBUTE, attribute(mesh.finishes, ITEM_4));
  geometry.setAttribute(SCATTER_ATTRIBUTE, attribute(mesh.scatters, 1));
  geometry.setIndex(mesh.indices);
  if (computeNormals) geometry.computeVertexNormals();
  return geometry;
}

/** One station of a ribbon: where it is, and its half width and height there. */
export interface RibbonStation {
  at: Point3;
  width: number;
  height: number;
}

/** Subtracts two points. */
function minus(a: Point3, b: Point3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/** Normalises a vector, leaving a zero vector alone. */
function unit(v: Point3): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** Cross product. */
function cross(a: Point3, b: Point3): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Adds a line lying on the surface: a bead with a top and two edges, open underneath. */
export function addRibbon(
  mesh: MeshArrays,
  stations: readonly RibbonStation[],
  color: VertexColor,
  finish: Finish,
  outwardFrom: Point3,
): void {
  const base = mesh.positions.length / ITEM_3;
  stations.forEach((station, i) => {
    const next = stations[Math.min(i + 1, stations.length - 1)] ?? station;
    const last = stations[Math.max(i - 1, 0)] ?? station;
    const tangent = unit(minus(next.at, last.at));
    const outward = unit(minus(station.at, outwardFrom));
    const side = unit(cross(tangent, outward));
    const [x, y, z] = station.at;
    const edge = (sign: number): Point3 => [
      x + side[0] * station.width * sign,
      y + side[1] * station.width * sign,
      z + side[2] * station.width * sign,
    ];
    const lean = (sign: number): Point3 =>
      unit([
        outward[0] * RIBBON_EDGE_LEAN + side[0] * sign,
        outward[1] * RIBBON_EDGE_LEAN + side[1] * sign,
        outward[2] * RIBBON_EDGE_LEAN + side[2] * sign,
      ]);
    pushVertex(mesh, edge(1), lean(1), color, finish);
    pushVertex(
      mesh,
      [
        x + outward[0] * station.height,
        y + outward[1] * station.height,
        z + outward[2] * station.height,
      ],
      outward,
      color,
      finish,
    );
    pushVertex(mesh, edge(-1), lean(-1), color, finish);
  });
  for (let i = 0; i < stations.length - 1; i++) {
    const at = base + i * ITEM_3;
    const up = at + ITEM_3;
    mesh.indices.push(
      at,
      up,
      at + 1,
      up,
      up + 1,
      at + 1,
      at + 1,
      up + 1,
      at + 2,
      up + 1,
      up + 2,
      at + 2,
    );
  }
}

/** Adds a closed round wire through points, for spectacle frames. */
export function addWire(
  mesh: MeshArrays,
  points: readonly Point3[],
  radius: number,
  color: VertexColor,
  finish: Finish,
  closed: boolean,
): void {
  const sides = ITEM_4;
  const base = mesh.positions.length / ITEM_3;
  const count = points.length;
  points.forEach((point, i) => {
    const next = points[closed ? (i + 1) % count : Math.min(i + 1, count - 1)] ?? point;
    const last = points[closed ? (i - 1 + count) % count : Math.max(i - 1, 0)] ?? point;
    const tangent = unit(minus(next, last));
    const side = unit(cross(tangent, [0, 1, 0.01]));
    const lift = unit(cross(side, tangent));
    for (let k = 0; k < sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const a = Math.cos(angle);
      const b = Math.sin(angle);
      const normal: Point3 = [
        side[0] * a + lift[0] * b,
        side[1] * a + lift[1] * b,
        side[2] * a + lift[2] * b,
      ];
      pushVertex(
        mesh,
        [
          point[0] + normal[0] * radius,
          point[1] + normal[1] * radius,
          point[2] + normal[2] * radius,
        ],
        normal,
        color,
        finish,
      );
    }
  });
  const spans = closed ? count : count - 1;
  for (let i = 0; i < spans; i++) {
    const at = base + i * sides;
    const up = base + ((i + 1) % count) * sides;
    for (let k = 0; k < sides; k++) {
      const turn = (k + 1) % sides;
      mesh.indices.push(at + k, at + turn, up + k, up + k, at + turn, up + turn);
    }
  }
}

/** A filled shape between two curves over a run of columns. */
export interface LensSpec {
  columns: number;
  rows: number;
  /** Where a vertex is, from a column share and a row share, each 0 to 1. */
  point(column: number, row: number): Point3;
  /** Its colour. */
  color(column: number, row: number): VertexColor;
  finish: Finish;
  /** True when columns run toward lower x, which turns the triangles over. */
  flip: boolean;
}

/** Adds a lens; its normals come from the triangles when the arrays are packed. */
export function addLens(mesh: MeshArrays, spec: LensSpec): void {
  const base = mesh.positions.length / ITEM_3;
  const across = spec.columns + 1;
  for (let c = 0; c <= spec.columns; c++) {
    for (let r = 0; r <= spec.rows; r++) {
      const column = c / spec.columns;
      const row = r / spec.rows;
      pushVertex(mesh, spec.point(column, row), [0, 0, 1], spec.color(column, row), spec.finish);
    }
  }
  const stride = spec.rows + 1;
  for (let c = 0; c < across - 1; c++) {
    for (let r = 0; r < spec.rows; r++) {
      const a = base + c * stride + r;
      const b = a + stride;
      if (spec.flip) mesh.indices.push(a, a + 1, b, b, a + 1, b + 1);
      else mesh.indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
}

/** Adds a flat disc, one fan of triangles, facing the viewer; its points come from an angle share. */
export function addDisc(
  mesh: MeshArrays,
  centre: Point3,
  rim: readonly Point3[],
  color: VertexColor,
  finish: Finish,
): void {
  const base = mesh.positions.length / ITEM_3;
  pushVertex(mesh, centre, [0, 0, 1], color, finish);
  for (const point of rim) pushVertex(mesh, point, [0, 0, 1], color, finish);
  rim.forEach((_, i) => {
    mesh.indices.push(base, base + 1 + i, base + 1 + ((i + 1) % rim.length));
  });
}

/** Lays a tapered ink line on the outermost surface of a head, through a path of (x, y) places. */
export function strokeOn(
  mesh: MeshArrays,
  surface: FaceSurface,
  path: (share: number) => readonly [number, number],
  width: number,
  height: number,
  color: VertexColor,
): void {
  const stations: RibbonStation[] = [];
  for (let i = 0; i <= STROKE_STEPS; i++) {
    const share = i / STROKE_STEPS;
    const [x, y] = path(share);
    const z = surface.outerFrontZ(x, y) + STROKE_PROUD;
    const shape = Math.max(STROKE_LEAST, Math.sin(share * Math.PI));
    stations.push({ at: [x, y, z], width: width * shape, height: height * shape });
  }
  addRibbon(mesh, stations, color, 'hard', OUTWARD_FROM);
}

/** A skin tone's own darker shade, for the creases drawn on it. */
export function creaseColor(skin: VertexColor): VertexColor {
  return shadeColor(skin, CREASE_DARK);
}
