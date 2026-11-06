/**
 * Decides whether a 2 Players fight can start with the devices at hand, and tells the pre-match screen
 * when that changes: touch with fewer than two gamepads and no keyboard seen cannot play hotseat.
 */

import { browserPads, invalidateBrowserPads } from '../input/padInput';
import { hotseatNeedsDevices } from '../input/touch';
import type { PreMatchGate } from '../ui/screens/preMatch';
import { touchMode } from '../ui/touchMode';

/** Number of gamepads the browser reports as connected. */
function connectedPads(): number {
  const pads = browserPads();
  let count = 0;
  for (let i = 0; i < pads.length; i++) if (pads[i]?.connected === true) count += 1;
  return count;
}

/** The gate for a hotseat fight; it follows touch mode, keyboard use and pad plug events live. */
export function hotseatGate(): PreMatchGate {
  const touch = touchMode();
  return {
    blocked: () => hotseatNeedsDevices(touch.isTouch(), connectedPads(), touch.keyboardUsed()),
    subscribe: (listener) => {
      const stopTouch = touch.onChange(listener);
      const onPadEvent = (): void => {
        invalidateBrowserPads();
        listener();
      };
      window.addEventListener('gamepadconnected', onPadEvent);
      window.addEventListener('gamepaddisconnected', onPadEvent);
      return () => {
        stopTouch();
        window.removeEventListener('gamepadconnected', onPadEvent);
        window.removeEventListener('gamepaddisconnected', onPadEvent);
      };
    },
  };
}
