import { describe, expect, it } from 'vitest';
import { failureSentence, plainCause } from '../../src/app/failure';
import { MissingDifficultyError } from '../../src/app/game';
import { RuntimeLoadError, RuntimeUnsupportedError } from '../../src/app/lazyRuntime';
import { MissingFighterError } from '../../src/ui/selectModel';

describe('a failed load of the game files', () => {
  it('points at the connection and Reload when a file did not arrive', () => {
    const cause = plainCause(new RuntimeLoadError());
    expect(cause).toMatch(/connection/);
    expect(cause).toMatch(/Reload/);
  });

  it('names an old browser when the code could not be read, and a reload only for a recent one', () => {
    const cause = plainCause(new RuntimeUnsupportedError());
    expect(cause).toMatch(/too old/);
    expect(cause).toMatch(/iOS 15/);
    expect(cause).toMatch(/if this browser is recent, press Reload/);
    expect(cause).not.toMatch(/connection/);
  });
});

describe('failureSentence', () => {
  it('names a known cause in words for a match that cannot start', () => {
    expect(failureSentence('start', new MissingFighterError('mody'))).toBe(
      'The match could not start: a chosen fighter could not be found.',
    );
    expect(plainCause(new MissingDifficultyError())).toBe('no difficulty was chosen');
  });

  it('names the failing part of a running match', () => {
    expect(failureSentence('drawing', new RangeError('GL_INVALID at 0x7ff'))).toBe(
      'The match stopped because the drawing failed: an unexpected error occurred (RangeError).',
    );
  });

  it('never shows the raw error text', () => {
    expect(failureSentence('start', new Error('secret path C:/x'))).not.toContain('secret');
    expect(failureSentence('start', 'a thrown string')).toContain('unexpected error');
  });
});
