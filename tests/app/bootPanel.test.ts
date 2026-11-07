import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const PAGE = readFileSync('index.html', 'utf8');
const SCRIPT = /<script>([\s\S]*?)<\/script>/.exec(PAGE)?.[1] ?? '';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0 Mobile/15E148 Safari/604.1';
const WATCHDOG_MS = 15_000;

type Listener = (event: Record<string, unknown>) => void;

/** The least an element needs here, recording what the script writes. */
class FakeElement {
  style: Record<string, string> = {};
  textContent = '';
  children: FakeElement[] = [];
  readonly listeners: Record<string, Listener> = {};
  setAttribute(): void {}
  appendChild(node: FakeElement): void {
    this.children.push(node);
  }
  removeChild(): void {}
  addEventListener(name: string, listener: Listener): void {
    this.listeners[name] = listener;
  }
  getContext(): null {
    return null;
  }
  /** All text under this element. */
  allText(): string {
    return [this.textContent, ...this.children.map((child) => child.allText())].join('\n');
  }
}

/** What a test can do to a page running the script. */
interface FakePage {
  body: FakeElement;
  boot(): {
    stage(name: string): void;
    fail(kind: string, error: unknown, sentence?: string): void;
    provide(key: string, read: () => string): void;
    text(): string;
    diagnosticsWanted: boolean;
  };
  fire(name: string, event: Record<string, unknown>): void;
  runTimers(): void;
}

/** Runs the inline script against a small fake page. */
function runScript(
  options: { search?: string; hidden?: boolean; ua?: string; clipboard?: object } = {},
): FakePage {
  const body = new FakeElement();
  const windowListeners: Record<string, Listener> = {};
  const timers: Array<{ run: () => void; delay: number }> = [];
  const fakeWindow = {
    innerWidth: 390,
    innerHeight: 664,
    devicePixelRatio: 3,
    location: { search: options.search ?? '', reload: () => undefined },
    screen: { width: 390, height: 844, orientation: { type: 'portrait-primary' } },
    visualViewport: { width: 390, height: 664, scale: 1, addEventListener: () => undefined },
    matchMedia: (query: string) => ({
      matches: query.includes('coarse') || query.includes('portrait'),
    }),
    addEventListener: (name: string, listener: Listener) => {
      windowListeners[name] = listener;
    },
    getSelection: () => null,
    setTimeout: (run: () => void, delay: number) => timers.push({ run, delay }),
    setInterval: () => 0,
    sessionStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  } as Record<string, unknown>;
  const fakeDocument = {
    hidden: options.hidden ?? false,
    body,
    createElement: () => new FakeElement(),
    querySelector: () => null,
    addEventListener: () => undefined,
  };
  const fakeNavigator = {
    userAgent: options.ua ?? IPHONE_UA,
    maxTouchPoints: 5,
    hardwareConcurrency: 4,
    deviceMemory: undefined,
    clipboard: options.clipboard,
  };
  runInNewContext(SCRIPT, {
    window: fakeWindow,
    document: fakeDocument,
    navigator: fakeNavigator,
  });
  return {
    body,
    boot: () => fakeWindow.__netaBoot as ReturnType<FakePage['boot']>,
    fire: (name, event) => windowListeners[name]?.(event),
    runTimers: () => {
      for (const timer of timers.splice(0)) if (timer.delay >= WATCHDOG_MS) timer.run();
    },
  };
}

describe('the inline boot script', () => {
  it('stays in old JavaScript, so a browser too old for the game can still show why', () => {
    expect(SCRIPT.length).toBeGreaterThan(0);
    expect(SCRIPT).not.toMatch(/=>|`|\blet\b|\bconst\b|\bclass\b|\?\.|\?\?/);
  });

  it('comes before the game bundle', () => {
    expect(PAGE.indexOf('<script>')).toBeLessThan(PAGE.indexOf('type="module"'));
  });

  it('explains every function in a comment and names its numbers', () => {
    const undocumented = [...SCRIPT.matchAll(/\n( *)function (\w+)\(/g)]
      .filter((match) => !SCRIPT.slice(0, match.index).trimEnd().endsWith('*/'))
      .map((match) => match[2]);
    expect(undocumented).toEqual([]);
    const body = SCRIPT.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/'[^'\n]*'/g, "''")
      .replace(/\bvar [A-Z_]+ =[^;]*;/g, '');
    expect(body).not.toMatch(/[^\w.]\d{2,}\b/);
  });

  it('sends nothing anywhere', () => {
    expect(SCRIPT).not.toMatch(/fetch|XMLHttpRequest|sendBeacon|WebSocket|\bImage\(/);
  });
});

describe('the panel', () => {
  it('stays away from a healthy page', () => {
    const page = runScript();
    page.boot().stage('title up');
    page.runTimers();
    expect(page.body.children).toEqual([]);
  });

  it('opens on ?diag=1, and asks the game for shader checks', () => {
    const page = runScript({ search: '?diag=1' });
    expect(page.body.children).toHaveLength(1);
    expect(page.boot().diagnosticsWanted).toBe(true);
    expect(runScript().boot().diagnosticsWanted).toBe(false);
  });

  it.each([
    ['the user agent', 'CriOS/120.0'],
    ['the iOS version', 'iOS 15.6'],
    ['the window and visual viewport', 'visual 390x664'],
    ['the orientation', 'portrait-primary'],
    ['the pointer', 'coarse'],
    ['the memory hints', 'memory not reported'],
    ['the cores', 'cores 4'],
    ['the quality tier', 'Quality: low'],
    ['the WebGL state', 'WebGL: not available'],
    ['the stage', 'Stage: title up'],
  ])('names %s', (_what, expected) => {
    const page = runScript({ search: '?diag=1' });
    page.boot().provide('Quality', () => 'low');
    page.boot().stage('title up');
    expect(page.boot().text()).toContain(expected);
  });

  it('says iOS hides its version on a desktop site', () => {
    const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4';
    expect(runScript({ ua }).boot().text()).toContain('desktop site');
  });

  it('opens by itself on a failure the game reports, with the plain cause', () => {
    const page = runScript();
    page.boot().fail('start', new Error('x'), 'The match could not start.');
    expect(page.body.children).toHaveLength(1);
    expect(page.body.allText()).toContain('The match could not start.');
  });

  it('keeps the first failure as the one it names', () => {
    const page = runScript();
    page.boot().fail('start', new Error('x'), 'First.');
    page.boot().fail('start', new Error('y'), 'Second.');
    expect(page.boot().text()).toContain('First.');
    expect(page.boot().text()).not.toContain('Second.');
    expect(page.body.children).toHaveLength(1);
  });

  it('calls a syntax failure an old browser, with a reload only if it is recent', () => {
    const page = runScript();
    page.fire('error', { error: { name: 'SyntaxError', message: 'Unexpected token' } });
    expect(page.boot().text()).toContain('too old');
    expect(page.boot().text()).toContain('If this browser is recent, press Reload.');
    expect(page.boot().text()).not.toMatch(/check the connection/i);
  });

  it('does not open over play for a script error that says nothing', () => {
    const page = runScript();
    page.fire('error', { message: 'Script error.', error: null });
    expect(page.body.children).toEqual([]);
    page.fire('error', { message: 'Script error.', error: { name: 'TypeError', message: 'real' } });
    expect(page.body.children).toHaveLength(1);
  });

  it('offers Copy only where there is a clipboard', () => {
    const labels = (page: FakePage): string[] =>
      page.body.children[0]?.children.map((child) => child.textContent) ?? [];
    expect(labels(runScript({ search: '?diag=1' }))).not.toContain('Copy');
    const clipboard = { writeText: () => Promise.resolve() };
    expect(labels(runScript({ search: '?diag=1', clipboard }))).toContain('Copy');
  });

  it('catches an entry script that fails to load, naming the file without the address', () => {
    const page = runScript();
    const script = { tagName: 'SCRIPT', src: 'https://secret.example.com/assets/index-abc.js' };
    page.fire('error', { target: script });
    const text = page.boot().text();
    expect(text).toContain('index-abc.js');
    expect(text).not.toContain('secret.example.com');
    expect(text).toMatch(/connection/i);
    expect(page.body.children).toHaveLength(1);
  });

  it('catches a promise nobody caught', () => {
    const page = runScript();
    page.fire('unhandledrejection', { reason: { name: 'TypeError', message: 'hasOwn missing' } });
    expect(page.boot().text()).toContain('hasOwn missing');
    expect(page.body.children).toHaveLength(1);
  });

  it('leaves out noise that means nothing is wrong', () => {
    const page = runScript();
    page.fire('unhandledrejection', { reason: { name: 'NotAllowedError', message: 'gesture' } });
    page.fire('error', {
      message: 'ResizeObserver loop completed with undelivered notifications.',
    });
    expect(page.body.children).toEqual([]);
  });

  it('strips addresses from an error stack', () => {
    const page = runScript();
    const stack = 'TypeError: nope\n at go (https://secret.example.com/assets/a.js:1:2)';
    page.fire('error', { error: { name: 'TypeError', message: 'nope', stack } });
    expect(page.boot().text()).not.toContain('secret.example.com');
    expect(page.boot().text()).toContain('/assets/a.js:1:2');
  });

  it('opens by itself if the title is not up in 15 seconds, naming the stage reached', () => {
    const page = runScript();
    page.boot().stage('bundle running');
    page.runTimers();
    expect(page.body.children).toHaveLength(1);
    expect(page.boot().text()).toContain('Stage: bundle running');
    expect(page.boot().text()).toContain('15 seconds');
  });

  it('gives a hidden tab more time, as its timers are throttled', () => {
    const page = runScript({ hidden: true });
    page.runTimers();
    expect(page.body.children).toEqual([]);
  });
});
