/**
 * The plain notice shown while the browser has taken the graphics away. A paused match waits underneath,
 * and everything comes back on its own when the browser returns the context. If it never does, the
 * reload button is the way on; the save lives in storage, so nothing kept is lost.
 */

import { CONTEXT_LOST_LINE, CONTEXT_RELOAD_LABEL } from './copy';

/** The notice over the page. */
export class ContextNotice {
  private node: HTMLElement | null = null;

  /** Shows the notice, once. */
  show(): void {
    if (this.node !== null) return;
    const node = document.createElement('div');
    node.className = 'context-notice';
    node.setAttribute('role', 'alert');
    const line = document.createElement('p');
    line.textContent = CONTEXT_LOST_LINE;
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = CONTEXT_RELOAD_LABEL;
    reload.addEventListener('click', () => location.reload());
    node.append(line, reload);
    document.body.append(node);
    this.node = node;
  }

  /** Takes the notice down. */
  hide(): void {
    this.node?.remove();
    this.node = null;
  }
}
