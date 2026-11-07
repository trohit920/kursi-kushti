/**
 * Plain-data description of a sculpted caricature head: one parametric system that any leader fills in,
 * so exaggeration stays the same kind for all. Lengths are whole hundredths of the head radius and
 * angles whole hundredths of a radian; the render layer reads this data, the core never renders it.
 */

/** One point on a curve, as two whole numbers in hundredths. */
export type CurvePoint = readonly [number, number];

/** Overall shape of the skull. */
export interface SkullShape {
  width: number;
  height: number;
  depth: number;
  /** How far up the skull's centre sits above the head's centre. */
  rise: number;
  /** How far back the skull's centre sits. */
  back: number;
}

/** The jaw and lower face. */
export interface JawShape {
  width: number;
  /** Half height of the jaw's mass. */
  height: number;
  depth: number;
  /** How far below the head's centre the jaw's mass sits. */
  drop: number;
}

/** The chin. */
export interface ChinShape {
  width: number;
  height: number;
  /** How far below the head's centre the chin sits. */
  drop: number;
  forward: number;
}

/** The cheeks, as a mirrored pair of pads. */
export interface CheekShape {
  x: number;
  y: number;
  size: number;
  forward: number;
}

/** The nose. */
export interface NoseShape {
  /** Height of the top of the bridge. */
  topY: number;
  /** Height of the tip. */
  tipY: number;
  /** How far the tip's centre stands in front of the face's plane. */
  length: number;
  /** Half width of the bridge. */
  bridge: number;
  /** Radius of the ball of the tip. */
  tip: number;
  /** How far each wing sits from the middle. */
  wing: number;
  /** Radius of each wing. */
  wingSize: number;
}

/** The ears, as a mirrored pair. */
export interface EarShape {
  y: number;
  size: number;
  /** How far the ear stands out from the skull. */
  flare: number;
  /** How far back along the side of the skull the ear sits. */
  back: number;
}

/** The brows: both the bone ridge and the hair on it. */
export interface BrowShape {
  /** How far the bone stands out. */
  ridge: number;
  /** Distance of the brow's inner end from the middle of the face. */
  x: number;
  /** Height of the inner end. */
  y: number;
  length: number;
  thick: number;
  /** How far the middle of the brow rises above a straight line between its ends. */
  arch: number;
  /** How far the outer end sits below the inner end. */
  fall: number;
}

/** The eyes. */
export interface EyeShape {
  x: number;
  y: number;
  width: number;
  /** Height of the open eye. */
  open: number;
  /** How far the outer corner sits below the inner corner. */
  fall: number;
  iris: number;
  /** How deep the socket is sunk. */
  socket: number;
}

/** The lips and mouth. */
export interface LipShape {
  y: number;
  width: number;
  upper: number;
  lower: number;
  /** How far the corners rise. */
  smile: number;
  /** How far the mouth stands open, or 0 for closed lips. */
  open: number;
  /** How much of an open mouth the teeth fill, in percent. */
  teethPct: number;
}

/** Strength of the drawn creases; 0 leaves one out. */
export interface CreaseShape {
  bag: number;
  smile: number;
  forehead: number;
  crow: number;
}

/** A soft swelling of the hair, placed by yaw and pitch; a spread is a distance over the head. */
export interface HairPuff {
  yaw: number;
  pitch: number;
  /** Extra thickness at its centre. */
  lift: number;
  spreadYaw: number;
  spreadPitch: number;
}

/** The hair: where it starts, how thick it is and how it is combed. */
export interface HairShape {
  /** Hairline as [yaw, pitch] points, front at yaw 0, in order of yaw from one side round to the other. */
  hairline: readonly CurvePoint[];
  thick: number;
  puffs: readonly HairPuff[];
  /** Combed locks across the head from side to side. */
  locks: number;
  /** Where a side parting runs, as a distance from the middle of the face. */
  partX: number;
  /** Depth of the side parting, or 0 for none. */
  partDepth: number;
  /** How much scalp shows through at the front and crown, in percent. */
  sparsePct: number;
  /** How grey the hair goes low on the sides, in percent. */
  greyPct: number;
  /** How much of the hair is grey strand by strand, all over, in percent. */
  saltPct: number;
  /** How lumpy the hair's outline is, as a thickness. */
  tousle: number;
  /** Pitch at which the hair stops on the way up; a quarter turn for a full head, less for a bald crown. */
  crown: number;
}

/** A beard grown on the skin. */
export interface BeardShape {
  /** Top edge as [x, y] points, going outward from the middle of the face; mirrored. */
  edge: readonly CurvePoint[];
  thick: number;
  /** Extra length at the chin. */
  chinLength: number;
  chinWidth: number;
  /** How far back round the jaw the beard goes, as yaw. */
  backYaw: number;
  /** How grey the beard is, strand by strand, in percent. */
  greyPct: number;
}

/** A moustache lying over the top lip. */
export interface MoustacheShape {
  y: number;
  width: number;
  height: number;
  /** How far the outer ends sit below the middle. */
  droop: number;
  thick: number;
  /** Share of grey mixed into the hair colour, in percent. */
  greyPct: number;
}

/** Glasses. */
export interface GlassesShape {
  y: number;
  /** Distance of each lens's centre from the middle of the face. */
  x: number;
  width: number;
  height: number;
  /** Thickness of the frame. */
  frame: number;
  /** Extra thickness of the top bar, for a browline frame, or 0 for an even one. */
  topBar: number;
  color: number;
}

/** A caricature head, from the skull out. */
export interface FaceSculpt {
  skull: SkullShape;
  jaw: JawShape;
  chin: ChinShape;
  cheek: CheekShape;
  nose: NoseShape;
  ear: EarShape;
  brow: BrowShape;
  eye: EyeShape;
  lips: LipShape;
  crease: CreaseShape;
  hair: HairShape;
  beard: BeardShape | null;
  moustache: MoustacheShape | null;
  glasses: GlassesShape | null;
}
