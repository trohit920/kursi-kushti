/**
 * Which fighters have a 3D model, and where its joints sit. Landmarks are shares of the model's bounds,
 * measured on the front view of the normalised model: x as a share of the half-width toward the
 * fighter's left (mirrored for the right), y as a share of the height from the soles. The defaults suit
 * the big-head caricatures, whose head and beard take about the top half of the height.
 */

/** A point on the front of a model, as shares of its half-width (x) and height (y). */
export interface LandmarkPoint {
  x: number;
  y: number;
}

/** Where a model's joints are, and how thick its parts are, for skinning it. */
export interface AvatarLandmarks {
  /** Pivot of the head; everything above it turns with the head. */
  neck: LandmarkPoint;
  shoulder: LandmarkPoint;
  elbow: LandmarkPoint;
  wrist: LandmarkPoint;
  hip: LandmarkPoint;
  knee: LandmarkPoint;
  ankle: LandmarkPoint;
  /** Thickness of each part about its bone line, as shares of the height. */
  torsoRadius: number;
  pelvisRadius: number;
  armRadius: number;
  legRadius: number;
  /**
   * Added to every arm spread, in radians, so arms hanging from shoulders set inside a broad body clear
   * it instead of sinking into it.
   */
  armSpreadExtra: number;
}

/** A fighter's model: its file under the site root, and its joints. */
export interface AvatarEntry {
  path: string;
  landmarks: AvatarLandmarks;
}

/** Joints of a big-head caricature in an A-pose: short legs, the head on the shoulders. */
export const CARICATURE_LANDMARKS: AvatarLandmarks = {
  neck: { x: 0, y: 0.45 },
  shoulder: { x: 0.52, y: 0.43 },
  elbow: { x: 0.73, y: 0.33 },
  wrist: { x: 0.84, y: 0.26 },
  hip: { x: 0.2, y: 0.17 },
  knee: { x: 0.2, y: 0.09 },
  ankle: { x: 0.21, y: 0.03 },
  torsoRadius: 0.15,
  pelvisRadius: 0.08,
  armRadius: 0.035,
  legRadius: 0.045,
  armSpreadExtra: 0.15,
};

/** Folder of the models under the site root. */
const MODEL_FOLDER = 'models/';
const MODEL_EXTENSION = '.glb';

/** The entry of a big-head caricature whose model is models/<id>.glb. */
function caricature(fighterId: string): AvatarEntry {
  return { path: `${MODEL_FOLDER}${fighterId}${MODEL_EXTENSION}`, landmarks: CARICATURE_LANDMARKS };
}

/**
 * Every fighter with a model; the rest are drawn as built figures. Ribbon has no drawing of his own yet,
 * Cockroach no drawing at all, and player-made fighters always use built figures. Maya's model keeps
 * its legs because the pipeline no longer cuts a ground disc under her (see optionsFor in the pipeline).
 */
export const AVATARS: Readonly<Record<string, AvatarEntry>> = {
  mody: caricature('mody'),
  shaw: caricature('shaw'),
  rahool: caricature('rahool'),
  gavel: caricature('gavel'),
  akhil: caricature('akhil'),
  kejri: caricature('kejri'),
  tez: caricature('tez'),
  palti: caricature('palti'),
  maya: caricature('maya'),
  cyber: caricature('cyber'),
  camera: caricature('camera'),
  anna: caricature('anna'),
};

/** The model entry of a fighter, or null when it is drawn as a built figure. */
export function avatarOf(fighterId: string): AvatarEntry | null {
  const known = Object.hasOwn(AVATARS, fighterId);
  return known ? (AVATARS[fighterId] ?? null) : null;
}
