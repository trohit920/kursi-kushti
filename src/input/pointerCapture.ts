/**
 * Keeps a finger's pointer on the control it started on. Capture is a nicety here: a browser without
 * it, or one that has already forgotten the pointer, must not stop the control from working.
 */

/** Captures a pointer where the browser can; otherwise nothing happens. */
export function capturePointer(element: Element, pointerId: number): void {
  if (typeof element.setPointerCapture !== 'function') return;
  try {
    element.setPointerCapture(pointerId);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
}
