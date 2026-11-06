/**
 * The one source for the size of the touch joystick. styles.css uses JOYSTICK_CSS to draw it and the
 * camera uses joystickSizePx to keep fighters clear of it, and a test ties the two together.
 */

const JOYSTICK_MIN_PX = 112;
const JOYSTICK_MAX_PX = 168;
const JOYSTICK_WIDTH_PERCENT = 22;
const JOYSTICK_HEIGHT_PERCENT = 40;
const PERCENT = 100;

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
