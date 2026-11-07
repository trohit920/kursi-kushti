/**
 * How much of a screen the camera keeps clear when two players share it by touch: the HUD on top, and
 * their controls along the bottom, whose real size comes from controlSizes. Fighters stand above them.
 */

import { NO_INSETS, type SafeFrame, type SafeInsets, safeFrameFor } from './cameraFraming';
import { duoClusterPx, duoEdgePadPx } from './controlSizes';

/** The pressed look's shadow under a key, in pixels. */
const KEY_SHADOW_PX = 5;

/** The safe frame of a screen with the two player controls on it. */
export function safeFrameForDuo(
  width: number,
  height: number,
  insets: SafeInsets = NO_INSETS,
): SafeFrame {
  const base = safeFrameFor(width, height, false, true, insets);
  const pad = Math.max(duoEdgePadPx(), insets.bottom);
  const controls = duoClusterPx(width, height).height + pad + KEY_SHADOW_PX;
  return { ...base, bottom: controls / height };
}
