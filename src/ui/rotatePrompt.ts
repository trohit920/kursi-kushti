/**
 * The "turn your phone sideways" cover. On a touch device held upright it hides the page behind a
 * full-screen message, and tells its owner the moment it appears so a running match can pause. It
 * lifts by itself when the device is turned, and never resumes anything.
 */

import { shouldShowRotatePrompt } from '../input/touch';
import type { TouchMode } from './touchMode';

const PROMPT_ID = 'rotate-prompt';
const NEEDED_CLASS = 'rotate-needed';
const PROMPT_HEADING = 'Turn your phone sideways';
const PROMPT_LINE = 'Neta Brawls plays in landscape. Any match in progress is paused.';

/** Builds the cover's content: a phone outline, a heading and one line. */
function buildPrompt(): HTMLElement {
  const root = document.createElement('div');
  root.id = PROMPT_ID;
  root.setAttribute('role', 'alert');
  root.hidden = true;
  const phone = document.createElement('div');
  phone.className = 'rotate-phone';
  phone.setAttribute('aria-hidden', 'true');
  const heading = document.createElement('p');
  heading.className = 'rotate-heading';
  heading.textContent = PROMPT_HEADING;
  const line = document.createElement('p');
  line.className = 'rotate-line';
  line.textContent = PROMPT_LINE;
  root.append(phone, heading, line);
  return root;
}

/** Shows the cover while a device whose main pointer is a finger is upright. */
export class RotatePrompt {
  private readonly root = buildPrompt();
  private readonly touch: TouchMode;
  private readonly onShown: () => void;
  private shown = false;
  private readonly refresh = (): void => this.update();

  constructor(parent: HTMLElement, touch: TouchMode, onShown: () => void) {
    this.touch = touch;
    this.onShown = onShown;
    parent.append(this.root);
    window.addEventListener('resize', this.refresh);
    window.addEventListener('orientationchange', this.refresh);
    this.touch.onChange(this.refresh);
    this.update();
  }

  /** Whether the cover is up now. */
  isShown(): boolean {
    return this.shown;
  }

  /** Shows or hides the cover for the current window; onShown runs when it newly appears. */
  private update(): void {
    const show = shouldShowRotatePrompt(
      window.innerWidth,
      window.innerHeight,
      this.touch.isCoarsePrimary(),
    );
    if (show === this.shown) return;
    this.shown = show;
    this.root.hidden = !show;
    document.body.classList.toggle(NEEDED_CLASS, show);
    if (show) this.onShown();
  }
}
