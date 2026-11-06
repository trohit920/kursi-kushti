/**
 * The pause menu and its quit confirmation, drawn over the frozen match. Both are short menus of real
 * buttons; Esc resumes from the menu and steps back from the confirmation.
 */

import {
  PAUSE_HEADING,
  PAUSE_NOTE,
  PAUSE_OPTIONS_LABEL,
  PAUSE_QUIT_LABEL,
  PAUSE_RESUME_LABEL,
  QUIT_RUN_CONFIRM_LABEL,
  QUIT_RUN_HEADING,
  QUIT_RUN_KEEP_LABEL,
  QUIT_RUN_LINE,
} from '../copy';
import { REMATCH_ARM_DELAY_MS } from '../rematchGuard';
import type { Screen } from '../router';
import { element, screenRoot } from './dom';
import { type MenuItem, MenuList } from './menuList';

/** What the pause menu can do. */
export interface PauseActions {
  onResume(): void;
  onOptions(): void;
  onQuit(): void;
}

/** What the quit confirmation can do. */
export interface QuitConfirmActions {
  onKeep(): void;
  onQuit(): void;
}

/** Builds a panel screen over the match: heading, optional line, a menu, and Esc as its back key. */
function overlayScreen(
  name: string,
  heading: string,
  line: string,
  items: readonly MenuItem[],
  onEscape: () => void,
): Screen {
  const node = screenRoot(name);
  node.classList.add('over-match');
  const list = new MenuList(items, 'menu-list pause-list', REMATCH_ARM_DELAY_MS);
  const panel = element('div', 'pause-panel');
  panel.append(
    element('h2', 'screen-heading', heading),
    element('p', 'pause-note', line),
    list.node,
  );
  node.append(panel);
  return {
    name,
    node,
    onShown: () => list.onShown(),
    onKey: (event) => {
      if (event.code === 'Escape') onEscape();
      else list.onKey(event);
    },
    dispose: () => list.dispose(),
  };
}

/** Builds the pause menu. */
export function pauseScreen(actions: PauseActions): Screen {
  return overlayScreen(
    'pause',
    PAUSE_HEADING,
    PAUSE_NOTE,
    [
      { label: PAUSE_RESUME_LABEL, onSelect: actions.onResume },
      { label: PAUSE_OPTIONS_LABEL, onSelect: actions.onOptions },
      { label: PAUSE_QUIT_LABEL, onSelect: actions.onQuit },
    ],
    actions.onResume,
  );
}

/** Builds the step that asks before a run is thrown away; the safe choice comes first. */
export function quitConfirmScreen(actions: QuitConfirmActions): Screen {
  return overlayScreen(
    'pause-confirm',
    QUIT_RUN_HEADING,
    QUIT_RUN_LINE,
    [
      { label: QUIT_RUN_KEEP_LABEL, onSelect: actions.onKeep },
      { label: QUIT_RUN_CONFIRM_LABEL, onSelect: actions.onQuit },
    ],
    actions.onKeep,
  );
}
