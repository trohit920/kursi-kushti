/**
 * The pause menu as a small state machine: which view is showing, and what each press does next.
 * Hiding the tab can only pause, never resume, and a quit that would end a run asks once first.
 */

/** Where the pause flow is: the match running, or one of the pause views, or left for good. */
export type PauseView = 'playing' | 'menu' | 'options' | 'confirmQuit' | 'left';

/** What can happen to the pause flow. */
export type PauseAction = 'toggle' | 'hide' | 'resume' | 'options' | 'quit' | 'back';

/** The next view after an action; confirmQuit says a quit must be asked about before it counts. */
export function pauseTransition(
  current: PauseView,
  action: PauseAction,
  confirmQuit = false,
): PauseView {
  switch (current) {
    case 'playing':
      return action === 'toggle' || action === 'hide' ? 'menu' : 'playing';
    case 'menu':
      return fromMenu(action, confirmQuit);
    case 'options':
      return action === 'toggle' || action === 'back' ? 'menu' : 'options';
    case 'confirmQuit':
      return fromConfirm(action);
    case 'left':
      return 'left';
  }
}

/** The pause menu's own buttons. */
function fromMenu(action: PauseAction, confirmQuit: boolean): PauseView {
  if (action === 'toggle' || action === 'resume') return 'playing';
  if (action === 'options') return 'options';
  if (action === 'quit') return confirmQuit ? 'confirmQuit' : 'left';
  return 'menu';
}

/** The "really quit?" step: a second quit leaves, back or Esc returns to the menu. */
function fromConfirm(action: PauseAction): PauseView {
  if (action === 'quit') return 'left';
  if (action === 'resume') return 'playing';
  if (action === 'toggle' || action === 'back') return 'menu';
  return 'confirmQuit';
}
