import { describe, expect, it } from 'vitest';
import { type PauseAction, type PauseView, pauseTransition } from '../../src/ui/pauseModel';

describe('pauseTransition', () => {
  it.each<[PauseView, PauseAction, PauseView]>([
    ['playing', 'toggle', 'menu'],
    ['playing', 'hide', 'menu'],
    ['playing', 'resume', 'playing'],
    ['playing', 'options', 'playing'],
    ['playing', 'quit', 'playing'],
    ['menu', 'toggle', 'playing'],
    ['menu', 'resume', 'playing'],
    ['menu', 'hide', 'menu'],
    ['menu', 'options', 'options'],
    ['menu', 'back', 'menu'],
    ['options', 'toggle', 'menu'],
    ['options', 'back', 'menu'],
    ['options', 'hide', 'options'],
    ['options', 'quit', 'options'],
    ['confirmQuit', 'toggle', 'menu'],
    ['confirmQuit', 'back', 'menu'],
    ['confirmQuit', 'resume', 'playing'],
    ['confirmQuit', 'hide', 'confirmQuit'],
    ['left', 'toggle', 'left'],
    ['left', 'resume', 'left'],
  ])('%s + %s gives %s', (current, action, expected) => {
    expect(pauseTransition(current, action)).toBe(expected);
  });

  it('quits straight away when there is nothing to confirm', () => {
    expect(pauseTransition('menu', 'quit')).toBe('left');
    expect(pauseTransition('menu', 'quit', false)).toBe('left');
  });

  it('asks first when the quit would end a run, and leaves on the second ask', () => {
    const asking = pauseTransition('menu', 'quit', true);
    expect(asking).toBe('confirmQuit');
    expect(pauseTransition(asking, 'quit', true)).toBe('left');
  });

  it('never wakes a tab that was hidden: hiding only ever pauses', () => {
    for (const view of ['playing', 'menu', 'options', 'confirmQuit'] as const) {
      expect(pauseTransition(view, 'hide')).not.toBe('playing');
    }
  });
});
