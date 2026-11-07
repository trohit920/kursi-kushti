import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROMPT_KEYS, PROMPT_TAP } from '../../src/ui/copy';

const WIRING = readFileSync('src/app/deviceWiring.ts', 'utf8');
const TOUCH_CSS = readFileSync('src/ui/touch.css', 'utf8');
const PHONE_CSS = readFileSync('src/ui/phone.css', 'utf8');
const TITLE = readFileSync('src/ui/screens/title.ts', 'utf8');
const MATCH_VIEW = readFileSync('src/render/matchView.ts', 'utf8');
const PORTRAIT = readFileSync('src/render/portrait.ts', 'utf8');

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
