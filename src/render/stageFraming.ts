/**
 * How the menu stage frames its fighters for a canvas shape, as pure numbers. Wide screens show a fixed
 * height of the scene. A narrower one pulls back until a pair stands apart, and on a tall screen the floor
 * rises clear of the roster, or a lone preview stands in the band above the option rows.
 */

/** Aspect below which a screen counts as tall. */
const TALL_ASPECT = 1.2;
/** Scene units a pair needs across the canvas, at the duel anchors of a quarter from the centre. */
const DUEL_VISIBLE_WIDTH = 7.2;
/** An anchor this far out is a lone preview beside a panel, not one of a pair. */
const SOLO_ANCHOR = 0.5;
/** Scene units from the bottom to the top of a canvas, for a tall screen's lone preview. */
const SOLO_VISIBLE_HEIGHT = 11.5;
/** Where a tall screen's lone preview stands, as a share of the height below the floor line. */
const SOLO_GROUND_FRACTION = 0.68;
/** Where a tall screen's pair stands, as a share of the height below the floor line. */
const TALL_GROUND_FRACTION = 0.44;

/** Where a slot stands, as a share of the half-width from the centre. */
export type Anchors = readonly [number, number];

/** How a canvas frames the stage. */
export interface StageFraming {
  /** Scene units from the bottom to the top of the canvas. */
  visibleHeight: number;
  /** Share of the canvas height below the floor line. */
  groundFraction: number;
  anchors: Anchors;
}

/** The framing of a wide screen. */
export const LANDSCAPE_STAGE = { visibleHeight: 4.4, groundFraction: 0.3 } as const;

/** The framing for a canvas shape and the slots a screen asked for. */
export function stageFraming(aspect: number, anchors: Anchors): StageFraming {
  const solo = Math.abs(anchors[0]) > SOLO_ANCHOR;
  if (aspect < TALL_ASPECT && solo) {
    return {
      visibleHeight: SOLO_VISIBLE_HEIGHT,
      groundFraction: SOLO_GROUND_FRACTION,
      anchors: [0, 0],
    };
  }
  const visibleHeight = Math.max(LANDSCAPE_STAGE.visibleHeight, DUEL_VISIBLE_WIDTH / aspect);
  const groundFraction =
    aspect < TALL_ASPECT ? TALL_GROUND_FRACTION : LANDSCAPE_STAGE.groundFraction;
  return solo ? { ...LANDSCAPE_STAGE, anchors } : { visibleHeight, groundFraction, anchors };
}
