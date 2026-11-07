import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunFlow, type RunHost } from '../../src/app/runFlow';
import { getFighterDef } from '../../src/core/data/fighters';
import { createMatch } from '../../src/core/match';
import type { MatchState } from '../../src/core/types';
import type { Screen } from '../../src/ui/router';
import type { BracketOptions } from '../../src/ui/screens/bracket';
import { skipIntro } from '../core/helpers';

/** Every bracket screen the run built, so a test can press its button. */
const brackets: BracketOptions[] = [];

vi.mock('../../src/ui/screens/bracket', () => ({
  bracketScreen: (options: BracketOptions): Screen => {
    brackets.push(options);
    return { name: 'bracket', node: {} as HTMLElement };
  },
}));

/** A page node that accepts any property or call; the tournament bracket builds real screens. */
function stubNode(): unknown {
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'classList' || key === 'style' || key === 'dataset') {
        target[key] = stubNode();
        return target[key];
      }
      return () => undefined;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}

/** A host that records the calls a run makes, with no screens behind it. */
function rig() {
  const calls: string[] = [];
  const host: RunHost = {
    requireDef: (fighterId) => getFighterDef(fighterId),
    showPlain: () => calls.push('plain'),
    showFight: () => calls.push('fight'),
    awardRun: () => {
      calls.push('award');
      return { before: {} as never, after: {} as never };
    },
    showRunResults: () => calls.push('results'),
    leave: () => calls.push('leave'),
  };
  return { run: new RunFlow(host), calls };
}

beforeEach(() => {
  brackets.length = 0;
  vi.stubGlobal('document', { createElement: () => stubNode() });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RunFlow.abandon', () => {
  it('drops a rally in progress without awarding or showing anything more', () => {
    const { run, calls } = rig();
    run.begin('rally', 'mody', 'mla');
    expect(run.isActive()).toBe(true);
    run.abandon();
    expect(run.isActive()).toBe(false);
    expect(calls).toEqual(['fight']);
  });

  it('drops a tournament in progress without awarding or showing anything more', () => {
    const { run, calls } = rig();
    run.begin('tournament', 'mody', 'mla');
    expect(run.isActive()).toBe(true);
    run.abandon();
    expect(run.isActive()).toBe(false);
    expect(calls).toEqual(['plain']);
  });

  it('is harmless when no run is active', () => {
    const { run, calls } = rig();
    run.abandon();
    expect(run.isActive()).toBe(false);
    expect(calls).toEqual([]);
  });
});

/** A finished fight that the player won, for a run to take in. */
function wonFight(): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: 42 }));
  return { ...state, winner: 0 };
}

describe('RunFlow awards before the final screen', () => {
  it('awards a won tournament at the last fight and shows results only on the button', () => {
    const { run, calls } = rig();
    run.begin('tournament', 'mody', 'mla');
    run.fightEnded(wonFight());
    run.fightEnded(wonFight());
    expect(calls.filter((call) => call === 'award')).toEqual([]);
    run.fightEnded(wonFight());
    expect(calls.filter((call) => call === 'award')).toEqual(['award']);
    expect(calls.filter((call) => call === 'results')).toEqual([]);
    expect(run.isActive()).toBe(false);
    brackets[brackets.length - 1]?.onAction();
    expect(calls.filter((call) => call === 'award')).toEqual(['award']);
    expect(calls.filter((call) => call === 'results')).toEqual(['results']);
  });

  it('awards exactly once even if the results button is pressed twice', () => {
    const { run, calls } = rig();
    run.begin('tournament', 'mody', 'mla');
    for (let fight = 0; fight < 3; fight++) run.fightEnded(wonFight());
    brackets[brackets.length - 1]?.onAction();
    brackets[brackets.length - 1]?.onAction();
    expect(calls.filter((call) => call === 'award')).toHaveLength(1);
  });

  it('awards a lost tournament once, at the fight that ended it', () => {
    const { run, calls } = rig();
    run.begin('tournament', 'mody', 'mla');
    run.fightEnded({ ...wonFight(), winner: 1 });
    expect(calls.filter((call) => call === 'award')).toHaveLength(1);
    expect(calls.filter((call) => call === 'results')).toEqual([]);
  });

  it('awards and shows a rally together, as before', () => {
    const { run, calls } = rig();
    run.begin('rally', 'mody', 'mla');
    run.fightEnded({ ...wonFight(), winner: 1 });
    expect(calls.slice(-2)).toEqual(['award', 'results']);
  });
});
