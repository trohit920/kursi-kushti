/**
 * The look of a figure: one shared physically based material whose surface varies by vertex, so a body
 * part stays one draw call whatever it is made of. Each vertex carries a finish (cloth, satin skin,
 * sheened hair, leather, hard plastic, metal), and a small shader patch reads it, giving the figures
 * the look of a good vinyl collectible rather than a flat cartoon or a real person.
 */

import * as THREE from 'three';
import { WEAVE_SIZE } from './arenaMaps';
import { mapTextures } from './surfaceTextures';

/** How much of a thread pattern a surface shows; this value means hair, stretching it into strands. */
export const WEAVE_AS_STRANDS = -0.5;

/** What a figure's surface is made of. */
export type Finish =
  | 'cloth'
  | 'skin'
  | 'hair'
  | 'matteHair'
  | 'leather'
  | 'hard'
  | 'metal'
  | 'gloss';

/** The values one finish stores on its vertices. */
export interface FinishValues {
  roughness: number;
  metalness: number;
  /** Strength of the thread pattern, or WEAVE_AS_STRANDS for hair. */
  weave: number;
  /** Soft glow toward a surface's edge, as cloth has. */
  sheen: number;
  /** Warmth of light soaking into a surface; skin only. */
  scatter: number;
}

/** Every finish. */
export const FINISHES: Readonly<Record<Finish, FinishValues>> = {
  cloth: { roughness: 0.88, metalness: 0, weave: 0.5, sheen: 0.42, scatter: 0 },
  skin: { roughness: 0.56, metalness: 0, weave: 0, sheen: 0, scatter: 1 },
  hair: { roughness: 0.46, metalness: 0, weave: WEAVE_AS_STRANDS, sheen: 0.1, scatter: 0 },
  matteHair: { roughness: 0.74, metalness: 0, weave: WEAVE_AS_STRANDS, sheen: 0.06, scatter: 0 },
  leather: { roughness: 0.38, metalness: 0, weave: 0, sheen: 0, scatter: 0 },
  hard: { roughness: 0.46, metalness: 0, weave: 0, sheen: 0, scatter: 0 },
  metal: { roughness: 0.34, metalness: 0.9, weave: 0, sheen: 0, scatter: 0 },
  gloss: { roughness: 0.16, metalness: 0, weave: 0, sheen: 0, scatter: 0 },
};

/**
 * How lit skin warms at full scatter, red to blue. Kept close to neutral so that a skin tone stays the
 * colour in the palette and the roster's narrow range of tones is not widened by the light.
 */
export const SKIN_FALLOFF_TINT: readonly [number, number, number] = [1.04, 0.99, 0.96];

/** Attribute with roughness, metalness, weave and sheen. */
export const FINISH_ATTRIBUTE = 'figureFinish';
/** Attribute with scatter. */
export const SCATTER_ATTRIBUTE = 'figureScatter';
const FINISH_ITEM_SIZE = 4;

/** Colour a figure glows when a hit lands. */
export const FLASH_COLOR = 0xffe9c2;
const WHITE = 0xffffff;
/** Thread pattern's map size: a small tile, as a figure never fills the screen. */
const WEAVE_ANISOTROPY = 4;
const WEAVE_NORMAL_SCALE = 1;
/** Hair streaks: the thread tile stretched this far along a strand. */
const STRAND_STRETCH = 0.06;
/** Darkens a surface where it turns away from the viewer, softening the figure's edge. */
const EDGE_SHADE = 0.74;
const EDGE_WIDTH = 0.42;
/** Strength of cloth's soft edge glow, at the very edge and at full sheen. */
const SHEEN_GAIN = '2.0';
/** Keeps the sky's reflection at a glancing angle from greying dark hair and clothes. */
const GRAZING_REFLECTION = 0.3;
const FEATURE_LIFT = 0.28;
const SCATTER_FILL = 0.05;

const VERTEX_DECLARATIONS = `
attribute vec4 ${FINISH_ATTRIBUTE};
attribute float ${SCATTER_ATTRIBUTE};
varying vec4 vFigureFinish;
varying float vFigureScatter;
`;
const VERTEX_ASSIGNMENTS = `
vFigureFinish = ${FINISH_ATTRIBUTE};
vFigureScatter = ${SCATTER_ATTRIBUTE};
`;
const FRAGMENT_DECLARATIONS = `
varying vec4 vFigureFinish;
varying float vFigureScatter;
`;
const FRAGMENT_NORMAL = `
#ifdef USE_NORMALMAP_TANGENTSPACE
  float figureWeave = vFigureFinish.z;
  vec2 figureUv = figureWeave < 0.0 ? vNormalMapUv * vec2(1.0, ${STRAND_STRETCH}) : vNormalMapUv;
  vec3 figureMapN = texture2D(normalMap, figureUv).xyz * 2.0 - 1.0;
  figureMapN.xy *= normalScale * abs(figureWeave);
  normal = normalize(tbn * figureMapN);
#endif
`;
const SKIN_TINT_GLSL = `vec3(${SKIN_FALLOFF_TINT.join(', ')})`;
const FRAGMENT_SHADING = `
{
  float figureFacing = saturate(dot(normal, normalize(vViewPosition)));
  float figureEdge = 1.0 - figureFacing;
  float figureSheen = 1.0 + vFigureFinish.w * figureEdge * figureEdge * ${SHEEN_GAIN};
  vec3 figureTint = mix(vec3(1.0), ${SKIN_TINT_GLSL}, vFigureScatter) * figureSheen;
  float figureShade = mix(${EDGE_SHADE}, 1.0, smoothstep(0.0, ${EDGE_WIDTH}, figureFacing));
  reflectedLight.directDiffuse *= figureTint * figureShade;
  reflectedLight.indirectDiffuse *= figureTint * figureShade;
  reflectedLight.indirectSpecular *= mix(${GRAZING_REFLECTION}, 1.0, figureFacing);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vFigureScatter * ${SCATTER_FILL};
  #ifdef FIGURE_FEATURE
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ${FEATURE_LIFT};
  #endif
}
`;

/** Rewrites the standard shader so the surface comes from the vertex rather than a uniform. */
function patchShader(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>${VERTEX_DECLARATIONS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX_ASSIGNMENTS}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>${FRAGMENT_DECLARATIONS}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFigureFinish.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFigureFinish.y;')
    .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>${FRAGMENT_SHADING}`);
}

/** The shared weave map. */
function weaveNormal(): THREE.Texture {
  return mapTextures('weave', WEAVE_SIZE, WEAVE_ANISOTROPY).normalMap;
}

/** Builds a figure material; a feature material lifts its colours, so eyes stay readable in the dark. */
export function createFigureMaterial(
  side: THREE.Side,
  feature: boolean,
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: WHITE,
    emissive: FLASH_COLOR,
    emissiveIntensity: 0,
    vertexColors: true,
    side,
    normalMap: feature ? null : weaveNormal(),
    normalScale: new THREE.Vector2(WEAVE_NORMAL_SCALE, WEAVE_NORMAL_SCALE),
    fog: false,
  });
  if (feature) material.defines = { ...material.defines, FIGURE_FEATURE: '' };
  material.onBeforeCompile = patchShader;
  return material;
}

/** Stores a finish on every vertex of a geometry. */
export function setFinish(geometry: THREE.BufferGeometry, finish: Finish): void {
  const count = geometry.getAttribute('position').count;
  const { roughness, metalness, weave, sheen, scatter } = FINISHES[finish];
  const finishes = new Float32Array(count * FINISH_ITEM_SIZE);
  for (let i = 0; i < count; i++) {
    finishes.set([roughness, metalness, weave, sheen], i * FINISH_ITEM_SIZE);
  }
  geometry.setAttribute(FINISH_ATTRIBUTE, new THREE.BufferAttribute(finishes, FINISH_ITEM_SIZE));
  geometry.setAttribute(
    SCATTER_ATTRIBUTE,
    new THREE.BufferAttribute(new Float32Array(count).fill(scatter), 1),
  );
}
