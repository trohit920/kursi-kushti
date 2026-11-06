import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager, DUCK_FACTOR } from '../../src/audio/audioManager';
import { effectiveGain } from '../../src/audio/sfxMap';

/** Enough time for a music fade and the idle sleep to run out. */
const SETTLE_MS = 10_000;
/** The audio clock jumps this far to make the scheduler place new notes. */
const CLOCK_JUMP_SECONDS = 30;
const SAMPLE_RATE = 8000;

/** A stand-in for an audio parameter that remembers what it was told. */
function fakeParam(initial: number) {
  return {
    value: initial,
    targets: [] as number[],
    setTargetAtTime(target: number): void {
      this.targets.push(target);
    },
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  };
}

/** A stand-in for any audio node, with every member the manager and synth touch. */
function fakeNode(kind: string) {
  return {
    kind,
    disconnected: false,
    type: 'sine',
    context: null as unknown,
    curve: null as unknown,
    buffer: null as unknown,
    onended: null as unknown,
    gain: fakeParam(1),
    frequency: fakeParam(0),
    Q: fakeParam(0),
    threshold: fakeParam(0),
    knee: fakeParam(0),
    ratio: fakeParam(0),
    attack: fakeParam(0),
    release: fakeParam(0),
    connect<T>(destination: T): T {
      return destination;
    },
    disconnect(): void {
      this.disconnected = true;
    },
    start: () => undefined,
    stop: () => undefined,
  };
}

type FakeNode = ReturnType<typeof fakeNode>;

/** A fake audio context that keeps every node it makes, in the order they were made. */
function fakeContext() {
  const gains: FakeNode[] = [];
  const state = { running: 'running' as AudioContextState, oscillatorsBroken: false };
  const ctx = {
    currentTime: 0,
    sampleRate: SAMPLE_RATE,
    destination: fakeNode('destination'),
    get state(): AudioContextState {
      return state.running;
    },
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    createGain: () => {
      const node = fakeNode('gain');
      node.context = ctx;
      gains.push(node);
      return node;
    },
    createOscillator: () => {
      if (state.oscillatorsBroken) throw new RangeError('driver said no');
      return fakeNode('oscillator');
    },
    createBufferSource: () => fakeNode('source'),
    createBiquadFilter: () => fakeNode('filter'),
    createDynamicsCompressor: () => fakeNode('compressor'),
    createWaveShaper: () => fakeNode('shaper'),
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
  };
  return { ctx, gains, state };
}

/** Where the gains sit in the order the manager builds them: master ceiling, then these. */
const MUSIC_GAIN = 1;
const SFX_GAIN = 2;
const SFX_BUS = 3;
const FIRST_MUSIC_BUS = 4;

/** A manager on a fake context, unlocked as a first key press would. */
function unlockedRig() {
  const fake = fakeContext();
  const manager = new AudioManager(() => fake.ctx as unknown as AudioContext);
  return { ...fake, manager };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('AudioManager prepared ahead', () => {
  it('builds the context once, ahead of the first key, and stays silent until then', () => {
    const fake = fakeContext();
    let built = 0;
    const manager = new AudioManager(() => {
      built += 1;
      return fake.ctx as unknown as AudioContext;
    });
    manager.prepareAhead();
    manager.prepareAhead();
    expect(built).toBe(1);
    expect(manager.state()).toBeNull();
    manager.startMusic('menu');
    expect(vi.getTimerCount()).toBe(0);
    manager.unlock();
    expect(built).toBe(1);
    expect(manager.state()).not.toBeNull();
    expect(vi.getTimerCount()).toBe(1);
  });

  it('takes the volumes set while waiting', () => {
    const fake = fakeContext();
    const manager = new AudioManager(() => fake.ctx as unknown as AudioContext);
    manager.prepareAhead();
    manager.setVolumes({ masterVolume: 100, musicVolume: 0, sfxVolume: 100 });
    manager.unlock();
    expect(fake.gains[MUSIC_GAIN]?.gain.value).toBe(0);
  });

  it('still builds on the first key if preparing failed', () => {
    const fake = fakeContext();
    let tries = 0;
    const manager = new AudioManager(() => {
      tries += 1;
      if (tries === 1) throw new DOMException('no device yet', 'NotSupportedError');
      return fake.ctx as unknown as AudioContext;
    });
    manager.prepareAhead();
    manager.unlock();
    expect(manager.state()).not.toBeNull();
  });
});

describe('AudioManager first press', () => {
  /** A stand-in for the page, which only keeps listeners. */
  function fakeTarget() {
    const listeners = new Set<() => void>();
    return {
      target: {
        addEventListener: (_name: string, handler: () => void) => listeners.add(handler),
        removeEventListener: (_name: string, handler: () => void) => listeners.delete(handler),
      } as unknown as Window,
      press: () => {
        for (const handler of [...listeners]) handler();
      },
      count: () => listeners.size,
    };
  }

  it('hands the opening to defer, so the press itself does not wait', () => {
    const fake = fakeContext();
    let built = 0;
    let open: () => void = () => undefined;
    const manager = new AudioManager(() => {
      built += 1;
      return fake.ctx as unknown as AudioContext;
    });
    const page = fakeTarget();
    manager.unlockOnFirstGesture(page.target, (later) => {
      open = later;
    });
    page.press();
    page.press();
    expect(built).toBe(0);
    open();
    expect(built).toBe(1);
    expect(manager.state()).not.toBeNull();
  });

  it('wakes at once when a context was prepared ahead', () => {
    const fake = fakeContext();
    const manager = new AudioManager(() => fake.ctx as unknown as AudioContext);
    const page = fakeTarget();
    manager.prepareAhead();
    manager.unlockOnFirstGesture(page.target, () => {
      throw new RangeError('must not defer');
    });
    page.press();
    expect(manager.state()).not.toBeNull();
  });

  it('opens for a waiting press when a match starts, and only then', () => {
    const fake = fakeContext();
    const manager = new AudioManager(() => fake.ctx as unknown as AudioContext);
    manager.openIfGestured();
    expect(manager.state()).toBeNull();
    const page = fakeTarget();
    manager.unlockOnFirstGesture(page.target, () => undefined);
    page.press();
    manager.openIfGestured();
    expect(manager.state()).not.toBeNull();
  });

  it('passes on an unexpected error while preparing', () => {
    const manager = new AudioManager(() => {
      throw new RangeError('a bug');
    });
    expect(() => manager.prepareAhead()).toThrow(RangeError);
  });
});

describe('AudioManager music scheduler', () => {
  it('keeps exactly one timer through repeated starts and stops', () => {
    const { manager } = unlockedRig();
    manager.unlock();
    manager.startMusic('menu');
    manager.startMusic('match');
    manager.stopMusic();
    manager.startMusic('menu');
    manager.startMusic('match');
    manager.startMusic('match');
    vi.advanceTimersByTime(SETTLE_MS);
    expect(vi.getTimerCount()).toBe(1);
    manager.stopAll();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts a track asked for before the first gesture only once, when unlocked', () => {
    const { manager } = unlockedRig();
    manager.startMusic('menu');
    expect(vi.getTimerCount()).toBe(0);
    manager.unlock();
    manager.unlock();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe('AudioManager stopAll', () => {
  it('stops the music and its timer but lets a sound effect tail finish', () => {
    const { manager, gains } = unlockedRig();
    manager.unlock();
    manager.startMusic('match');
    manager.play('ko');
    manager.stopAll();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(gains[SFX_BUS]?.disconnected).toBe(false);
    expect(gains[FIRST_MUSIC_BUS]?.disconnected).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('can cut every effect when asked to, for a match that was quit', () => {
    const { manager, gains } = unlockedRig();
    manager.unlock();
    manager.play('ko');
    manager.cutSfx();
    expect(gains[SFX_BUS]?.disconnected).toBe(true);
    expect(gains.at(-1)?.disconnected).toBe(false);
  });
});

describe('AudioManager volumes', () => {
  it('builds the graph at the saved volumes, so a volume of 0 never blips at full', () => {
    const { manager, gains } = unlockedRig();
    manager.setVolumes({ masterVolume: 0, musicVolume: 0, sfxVolume: 0 });
    manager.unlock();
    expect(gains[MUSIC_GAIN]?.gain.value).toBe(0);
    expect(gains[SFX_GAIN]?.gain.value).toBe(0);
  });

  it('builds the graph at a partial volume directly too', () => {
    const { manager, gains } = unlockedRig();
    manager.setVolumes({ masterVolume: 50, musicVolume: 100, sfxVolume: 40 });
    manager.unlock();
    expect(gains[MUSIC_GAIN]?.gain.value).toBeCloseTo(effectiveGain(50, 100));
    expect(gains[SFX_GAIN]?.gain.value).toBeCloseTo(effectiveGain(50, 40));
  });

  it('ducks the music when asked and brings it back, leaving effects alone', () => {
    const { manager, gains } = unlockedRig();
    manager.setVolumes({ masterVolume: 100, musicVolume: 80, sfxVolume: 60 });
    manager.unlock();
    manager.setDucked(true);
    expect(gains[MUSIC_GAIN]?.gain.targets.at(-1)).toBeCloseTo(
      effectiveGain(100, 80) * DUCK_FACTOR,
    );
    expect(gains[SFX_GAIN]?.gain.targets.at(-1)).toBeCloseTo(effectiveGain(100, 60));
    manager.setDucked(false);
    expect(gains[MUSIC_GAIN]?.gain.targets.at(-1)).toBeCloseTo(effectiveGain(100, 80));
  });
});

describe('AudioManager failure', () => {
  it('goes silent with one plain warning when the scheduler tick fails', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { manager, ctx, state } = unlockedRig();
    manager.unlock();
    manager.startMusic('match');
    state.oscillatorsBroken = true;
    ctx.currentTime = CLOCK_JUMP_SECONDS;
    vi.advanceTimersByTime(SETTLE_MS);
    ctx.currentTime = CLOCK_JUMP_SECONDS * 2;
    vi.advanceTimersByTime(SETTLE_MS);
    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0]?.[0]);
    expect(message).toContain('Web Audio');
    expect(message).not.toContain('driver said no');
    expect(vi.getTimerCount()).toBe(0);
    expect(() => manager.play('ko')).not.toThrow();
  });
});
