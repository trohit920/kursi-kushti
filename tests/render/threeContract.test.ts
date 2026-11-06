import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { programLinkDone } from '../../src/render/rendererHost';

/** Reads a source file of the installed Three.js. */
function threeSource(path: string): string {
  return readFileSync(`node_modules/three/src/renderers/webgl/${path}`, 'utf8');
}

describe('what the renderer host relies on inside Three.js', () => {
  it('still gives a program isReady, usedTimes and its GL handle', () => {
    const source = threeSource('WebGLProgram.js');
    expect(source).toContain('this.isReady = function');
    expect(source).toContain('this.usedTimes = 1');
    expect(source).toContain('this.program = program');
  });

  it('still frees a program only when usedTimes reaches zero, which is what pinning holds off', () => {
    expect(threeSource('WebGLPrograms.js')).toMatch(/--\s*program\.usedTimes === 0/);
  });
});

describe('programLinkDone', () => {
  it('asks the program when it can', () => {
    expect(programLinkDone({ isReady: () => false })).toBe(false);
    expect(programLinkDone({ isReady: () => true })).toBe(true);
  });

  it('counts as done without the method, which is the slower first use and no failure', () => {
    expect(programLinkDone({})).toBe(true);
  });
});
