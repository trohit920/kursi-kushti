/**
 * The plain notice shown while the browser has taken the graphics away. Over a match it covers the page,
 * with the paused match waiting underneath; over the menus it is a strip that blocks nothing, as they
 * still work. Everything comes back on its own when the browser returns the context. If it never does,
 * the reload button is the way on; the save lives in storage, so nothing kept is lost.
 */

import { CONTEXT_LOST_LINE, CONTEXT_LOST_MENU_LINE, RELOAD_LABEL } from './copy';

const NOTICE_CLASS = 'context-notice';
const MENU_NOTICE_CLASS = 'context-notice over-menu';

/** The notice over the page. */
export class ContextNotice {
  private node: HTMLElement | null = null;

  /** Shows the notice, once; inMatch says whether a match is waiting under it. */
  show(inMatch: boolean): void {
    if (this.node !== null) return;
    const node = document.createElement('div');
    node.className = inMatch ? NOTICE_CLASS : MENU_NOTICE_CLASS;
    node.setAttribute('role', 'alert');
    const line = document.createElement('p');
    line.textContent = inMatch ? CONTEXT_LOST_LINE : CONTEXT_LOST_MENU_LINE;
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = RELOAD_LABEL;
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
