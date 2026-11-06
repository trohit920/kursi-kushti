import { describe, expect, it } from 'vitest';
import { RunFlow, type RunHost } from '../../src/app/runFlow';
import { getFighterDef } from '../../src/core/data/fighters';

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

describe('RunFlow.abandon', () => {
  it('drops a run in progress without awarding or showing anything', () => {
    const { run, calls } = rig();
    run.begin('rally', 'mody', 'mla');
    expect(run.isActive()).toBe(true);
    run.abandon();
    expect(run.isActive()).toBe(false);
    expect(calls).toEqual(['fight']);
  });

  it('is harmless when no run is active', () => {
    const { run, calls } = rig();
    run.abandon();
    expect(run.isActive()).toBe(false);
    expect(calls).toEqual([]);
  });
});
