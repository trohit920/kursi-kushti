import { describe, expect, it } from 'vitest';
import { PauseController, type PauseHost } from '../../src/app/pauseController';

/** A host that writes down what it was asked to do. */
function rig(options: { running?: boolean; confirm?: boolean } = {}) {
  const calls: string[] = [];
  const state = { running: options.running ?? true, confirm: options.confirm ?? false };
  const host: PauseHost = {
    matchRunning: () => state.running,
    quitNeedsConfirm: () => state.confirm,
    freeze: () => calls.push('freeze'),
    thaw: () => calls.push('thaw'),
    show: (view) => calls.push(`show ${view}`),
    leave: () => calls.push('leave'),
  };
  return { pause: new PauseController(host), calls, state };
}

describe('PauseController', () => {
  it('freezes once and shows the menu, then thaws on the second toggle', () => {
    const { pause, calls } = rig();
    pause.request('toggle');
    expect(calls).toEqual(['freeze', 'show menu']);
    pause.request('toggle');
    expect(calls).toEqual(['freeze', 'show menu', 'thaw']);
    expect(pause.current()).toBe('playing');
  });

  it('does not freeze twice when the menu moves to options and back', () => {
    const { pause, calls } = rig();
    pause.request('toggle');
    pause.request('options');
    pause.request('back');
    expect(calls).toEqual(['freeze', 'show menu', 'show options', 'show menu']);
  });

  it('pauses on a hidden tab and a second hide changes nothing, and never resumes', () => {
    const { pause, calls } = rig();
    pause.request('hide');
    pause.request('hide');
    expect(calls).toEqual(['freeze', 'show menu']);
    expect(pause.current()).toBe('menu');
  });

  it('does nothing when no match is running', () => {
    const { pause, calls } = rig({ running: false });
    pause.request('toggle');
    pause.request('hide');
    expect(calls).toEqual([]);
  });

  it('leaves at once for a quit that needs no confirmation', () => {
    const { pause, calls } = rig();
    pause.request('toggle');
    pause.request('quit');
    expect(calls).toEqual(['freeze', 'show menu', 'leave']);
    expect(pause.current()).toBe('playing');
  });

  it('asks once before a quit that would end a run, and Esc backs out of the question', () => {
    const { pause, calls } = rig({ confirm: true });
    pause.request('toggle');
    pause.request('quit');
    expect(calls).toEqual(['freeze', 'show menu', 'show confirmQuit']);
    pause.request('toggle');
    expect(calls.at(-1)).toBe('show menu');
    pause.request('quit');
    pause.request('quit');
    expect(calls.at(-1)).toBe('leave');
    expect(calls.filter((call) => call === 'leave')).toHaveLength(1);
  });
});
