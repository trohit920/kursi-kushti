import { describe, expect, it } from 'vitest';
import { installPolyfills, type PolyfillScope } from '../../src/app/polyfills';
import { audioContextClass } from '../../src/audio/audioManager';
import { capturePointer } from '../../src/input/pointerCapture';

/** A scope without the newer method. */
function oldScope(): PolyfillScope {
  return { Object: {} } as unknown as PolyfillScope;
}

describe('installPolyfills', () => {
  it('gives an old browser Object.hasOwn, matching own keys only', () => {
    const scope = oldScope();
    installPolyfills(scope);
    const { hasOwn } = scope.Object;
    expect(hasOwn({ a: 1 }, 'a')).toBe(true);
    expect(hasOwn({ a: 1 }, 'toString')).toBe(false);
    expect(hasOwn(Object.create({ a: 1 }), 'a')).toBe(false);
  });

  it('does not lean on the method it stands in for', () => {
    const real = Object.hasOwn;
    const scope = oldScope();
    installPolyfills(scope);
    Reflect.deleteProperty(Object, 'hasOwn');
    try {
      expect(scope.Object.hasOwn({ a: 1 }, 'a')).toBe(true);
    } finally {
      Object.hasOwn = real;
    }
  });

  it('leaves a browser that has it alone', () => {
    const own = (): boolean => true;
    const scope = { Object: { hasOwn: own } };
    installPolyfills(scope as unknown as PolyfillScope);
    expect(scope.Object.hasOwn).toBe(own);
  });
});

describe('audioContextClass', () => {
  class Standard {}
  class Prefixed {}

  it('takes the standard class first', () => {
    const scope = { AudioContext: Standard, webkitAudioContext: Prefixed };
    expect(audioContextClass(scope)).toBe(Standard);
  });

  it('falls back to the prefixed one on an old Safari', () => {
    expect(audioContextClass({ webkitAudioContext: Prefixed })).toBe(Prefixed);
  });

  it('is null without either, so the game runs silent', () => {
    expect(audioContextClass({})).toBeNull();
  });
});

describe('capturePointer', () => {
  it('does nothing where the browser lacks the method', () => {
    expect(() => capturePointer({} as unknown as Element, 1)).not.toThrow();
  });

  it('asks for the pointer where it can', () => {
    const asked: number[] = [];
    const target = { setPointerCapture: (id: number) => asked.push(id) };
    capturePointer(target as unknown as Element, 4);
    expect(asked).toEqual([4]);
  });

  it('ignores a pointer the browser no longer knows', () => {
    const target = {
      setPointerCapture: () => {
        throw new DOMException('gone', 'NotFoundError');
      },
    };
    expect(() => capturePointer(target as unknown as Element, 4)).not.toThrow();
  });
});
