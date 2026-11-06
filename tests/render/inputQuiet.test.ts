import { describe, expect, it } from 'vitest';
import { InputQuiet } from '../../src/render/inputQuiet';

const QUIET_MS = 2000;

describe('InputQuiet', () => {
  it('counts from when it was made', () => {
    let now = 100;
    const quiet = new InputQuiet(() => now);
    expect(quiet.quietFor(QUIET_MS)).toBe(false);
    now = 100 + QUIET_MS;
    expect(quiet.quietFor(QUIET_MS)).toBe(true);
  });

  it('starts over at each input', () => {
    let now = 0;
    const quiet = new InputQuiet(() => now);
    now = 1900;
    quiet.noteInput();
    now = 3000;
    expect(quiet.quietFor(QUIET_MS)).toBe(false);
    now = 3900;
    expect(quiet.quietFor(QUIET_MS)).toBe(true);
  });
});
