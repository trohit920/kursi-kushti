/**
 * The one source for the size of the touch controls. styles.css uses the CSS clamps here to draw them and
 * the camera uses the pixel sizes to keep fighters clear of them, and a test ties the two together. The
 * two player controls have their own: every button at least a finger wide, and both sets on one screen.
 */

const JOYSTICK_MIN_PX = 112;
const JOYSTICK_MAX_PX = 168;
const JOYSTICK_WIDTH_PERCENT = 22;
const JOYSTICK_HEIGHT_PERCENT = 40;
const PERCENT = 100;

/** On-screen key sizes; a test ties these to SCREEN_KEY_CSS and so to styles.css. */
export const KEY_MIN_PX = 48;
export const KEY_MAX_PX = 64;
export const KEY_WIDTH_PERCENT = 6.5;
export const KEY_HEIGHT_PERCENT = 11;
export const KEY_GAP_MIN_PX = 4;
export const KEY_GAP_MAX_PX = 8;
export const KEY_GAP_WIDTH_PERCENT = 0.7;
export const KEYS_ACROSS = 3;
/** The clamps styles.css must use for the keys, built from the numbers framing relies on. */
export const SCREEN_KEY_CSS = {
  size: `clamp(${KEY_MIN_PX}px, min(${KEY_WIDTH_PERCENT}vw, ${KEY_HEIGHT_PERCENT}vh), ${KEY_MAX_PX}px)`,
  gap: `clamp(${KEY_GAP_MIN_PX}px, ${KEY_GAP_WIDTH_PERCENT}vw, ${KEY_GAP_MAX_PX}px)`,
} as const;

/** The clamp styles.css must use for the joystick's width and height. */
export const JOYSTICK_CSS = `clamp(${JOYSTICK_MIN_PX}px, min(${JOYSTICK_WIDTH_PERCENT}vw, ${JOYSTICK_HEIGHT_PERCENT}vh), ${JOYSTICK_MAX_PX}px)`;

/** Side in pixels of the joystick's base on a screen of this size, as styles.css works it out. */
export function joystickSizePx(width: number, height: number): number {
  const wanted = Math.min(
    (JOYSTICK_WIDTH_PERCENT * width) / PERCENT,
    (JOYSTICK_HEIGHT_PERCENT * height) / PERCENT,
  );
  return Math.min(JOYSTICK_MAX_PX, Math.max(JOYSTICK_MIN_PX, wanted));
}

/** The least a button may be for a finger, in CSS pixels. */
export const MIN_TOUCH_KEY_PX = 44;
const DUO_KEY_MAX_PX = 64;
const DUO_KEY_WIDTH_PERCENT = 6;
const DUO_KEY_HEIGHT_PERCENT = 13;
const DUO_STICK_MIN_PX = 88;
const DUO_STICK_MAX_PX = 150;
const DUO_STICK_WIDTH_PERCENT = 14;
const DUO_STICK_HEIGHT_PERCENT = 26;
const DUO_GAP_PX = 4;
const DUO_CLUSTER_GAP_PX = 8;
const DUO_COLUMNS = 3;
const DUO_ROWS = 2;
/** Below this aspect each player's stick sits above their buttons, not beside them. */
const DUO_TALL_ASPECT = 1.2;

/** The clamp styles.css must use for a two player button. */
export const DUO_KEY_CSS = `clamp(${MIN_TOUCH_KEY_PX}px, min(${DUO_KEY_WIDTH_PERCENT}vw, ${DUO_KEY_HEIGHT_PERCENT}vh), ${DUO_KEY_MAX_PX}px)`;
/** The clamp styles.css must use for a two player stick. */
export const DUO_STICK_CSS = `clamp(${DUO_STICK_MIN_PX}px, min(${DUO_STICK_WIDTH_PERCENT}vw, ${DUO_STICK_HEIGHT_PERCENT}vh), ${DUO_STICK_MAX_PX}px)`;

/** One player's controls on a screen of this size, in pixels. */
export interface DuoCluster {
  key: number;
  stick: number;
  width: number;
  height: number;
}

/** Keeps a share of the screen between two limits, as a CSS clamp of min(vw, vh) does. */
function clampedShare(
  width: number,
  height: number,
  shares: { width: number; height: number },
  limits: { min: number; max: number },
): number {
  const wanted = Math.min((shares.width * width) / PERCENT, (shares.height * height) / PERCENT);
  return Math.min(limits.max, Math.max(limits.min, wanted));
}

/** The padding between a screen's edges and the two player controls, in pixels. */
export function duoEdgePadPx(): number {
  return DUO_CLUSTER_GAP_PX;
}

/** The size of one player's controls, as duoKeys.css lays them out. */
export function duoClusterPx(width: number, height: number): DuoCluster {
  const key = clampedShare(
    width,
    height,
    { width: DUO_KEY_WIDTH_PERCENT, height: DUO_KEY_HEIGHT_PERCENT },
    { min: MIN_TOUCH_KEY_PX, max: DUO_KEY_MAX_PX },
  );
  const stick = clampedShare(
    width,
    height,
    { width: DUO_STICK_WIDTH_PERCENT, height: DUO_STICK_HEIGHT_PERCENT },
    { min: DUO_STICK_MIN_PX, max: DUO_STICK_MAX_PX },
  );
  const gridWidth = DUO_COLUMNS * key + (DUO_COLUMNS - 1) * DUO_GAP_PX;
  const gridHeight = DUO_ROWS * key + (DUO_ROWS - 1) * DUO_GAP_PX;
  if (width / height < DUO_TALL_ASPECT) {
    return {
      key,
      stick,
      width: Math.max(stick, gridWidth),
      height: stick + DUO_GAP_PX + gridHeight,
    };
  }
  return {
    key,
    stick,
    width: stick + DUO_CLUSTER_GAP_PX + gridWidth,
    height: Math.max(stick, gridHeight),
  };
}
