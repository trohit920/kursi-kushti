import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROMPT_KEYS, PROMPT_TAP, TWO_PLAYER_TOUCH_LINES } from '../../src/ui/copy';

const WIRING = readFileSync('src/app/deviceWiring.ts', 'utf8');
const TOUCH_CSS = readFileSync('src/ui/touch.css', 'utf8');
const PHONE_CSS = `${readFileSync('src/ui/phone.css', 'utf8')}${readFileSync('src/ui/phoneTall.css', 'utf8')}`;
const TITLE = readFileSync('src/ui/screens/title.ts', 'utf8');
const MATCH_VIEW = readFileSync('src/render/matchView.ts', 'utf8');
const PORTRAIT = readFileSync('src/render/portrait.ts', 'utf8');

const STYLES = readFileSync('src/ui/styles.css', 'utf8');

describe('the hidden attribute', () => {
  it('wins over any display rule', () => {
    expect(STYLES).toMatch(/\[hidden\]\s*\{[^}]*display: none !important;/);
  });
});

describe('2 Players on any device', () => {
  const FLOW = readFileSync('src/app/flow.ts', 'utf8');
  const PRE_MATCH = readFileSync('src/ui/screens/preMatch.ts', 'utf8');
  const SESSION = readFileSync('src/app/matchSession.ts', 'utf8');

  it('has no gate, so Fight is always there', () => {
    expect(FLOW).not.toContain('Gate');
    expect(PRE_MATCH).not.toContain('needs a keyboard');
    expect(PRE_MATCH).not.toContain('gate');
    expect(existsSync('src/app/preMatchGate.ts')).toBe(false);
    expect(TOUCH_CSS).not.toContain('prematch-gate');
    expect(PHONE_CSS).not.toContain('prematch-gate');
  });

  it('opens the two player controls, fed through the second key layout', () => {
    expect(SESSION).toContain('new DuoKeys(');
    expect(readFileSync('src/ui/duoKeys.ts', 'utf8')).toContain('KEY_LAYOUTS');
  });

  it('tells touch players about the screen, not about keys', () => {
    expect(TWO_PLAYER_TOUCH_LINES[0]).toMatch(/left/i);
    expect(TWO_PLAYER_TOUCH_LINES[1]).toMatch(/right/i);
    expect(TOUCH_CSS).toContain('body.touch-ui .prematch-touch-line');
    expect(TOUCH_CSS).toContain('body.touch-ui .prematch-side .controls-list');
  });
});

describe('a select dossier on a short screen', () => {
  it('keeps its action in view and gives up the long text first', () => {
    expect(PHONE_CSS).toMatch(/\.dossier\s*\{[^}]*overflow: hidden/);
    expect(PHONE_CSS).toMatch(/\.dossier-moves\s*\{\s*display: none/);
    expect(PHONE_CSS).toMatch(/\.dossier-action\s*\{[^}]*flex: none/);
  });
});

describe('playing in any orientation', () => {
  it('has no cover, and nothing that pauses on a turn', () => {
    expect(TOUCH_CSS).not.toContain('rotate-prompt');
    expect(WIRING).not.toContain('pause');
  });

  it('keeps the only hint away from a match', () => {
    expect(PHONE_CSS).toContain(
      'body:not([data-screen="title"]):not([data-screen="menu"]) #landscape-hint',
    );
  });

  it('asks a touch player to tap, and a keyboard player for a key', () => {
    expect(PROMPT_TAP).toBe('Tap to start');
    expect(PROMPT_KEYS).toBe('Press any key');
    expect(TITLE).toContain('PROMPT_TAP');
    expect(PHONE_CSS).toContain('body.touch-ui .prompt-keys');
  });

  it('keeps the round 1 key list off the touch controls', () => {
    expect(PHONE_CSS).toMatch(/body\.touch-ui #hud \.controls-hint \{\s*display: none;/);
  });

  it.each([
    ['the match', MATCH_VIEW],
    ['the menu stage', PORTRAIT],
  ])('sizes %s from the viewport watch, not the raw window', (_name, source) => {
    expect(source).toContain('liveViewport()');
    expect(source).not.toContain('window.innerWidth');
    expect(source).not.toContain("addEventListener('resize'");
  });

  it('keeps menus clear of notches', () => {
    expect(PHONE_CSS).toContain('env(safe-area-inset-left)');
    expect(PHONE_CSS).toContain('env(safe-area-inset-bottom)');
  });
});

describe('buttons after a fight', () => {
  it('stay clear of the control positions on touch', () => {
    expect(PHONE_CSS).toContain('body.touch-ui .bracket-action');
    expect(PHONE_CSS).toContain('margin-bottom: calc(var(--keys-stack) - var(--footer-room))');
    expect(PHONE_CSS).toContain('body.touch-ui .results-panel .menu-list');
  });
});

describe('select at the shortest screens', () => {
  it('gives up the roster height and every long line so the action fits', () => {
    const block = /@media \(max-height: 270px\) \{[\s\S]*?\n\}/.exec(PHONE_CSS)?.[0] ?? '';
    expect(block).toContain('.dossier-archetype');
    expect(block).toContain('height: 38px');
    expect(block).toContain('--footer-room: calc(18px');
  });
});
