import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunFlow, type RunHost } from '../../src/app/runFlow';
import { getFighterDef } from '../../src/core/data/fighters';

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
    finishRun: () => calls.push('finish'),
    leave: () => calls.push('leave'),
  };
  return { run: new RunFlow(host), calls };
}

beforeEach(() => {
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
