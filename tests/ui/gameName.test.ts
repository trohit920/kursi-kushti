import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_NAME, GAME_NAME_HINDI } from '../../src/ui/copy';

describe('game name', () => {
  it('is Kursi Kushti in English and Devanagari', () => {
    expect(GAME_NAME).toBe('Kursi Kushti');
    expect(GAME_NAME_HINDI).toBe('कुर्सी कुश्ती');
  });

  it('matches the page title, the home-screen name, and the app manifest', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain(`<title>${GAME_NAME}</title>`);
    expect(html).toContain(`apple-mobile-web-app-title" content="${GAME_NAME}"`);
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as Record<
      string,
      string
    >;
    expect(manifest.name).toBe(GAME_NAME);
    expect(manifest.short_name).toBe(GAME_NAME);
  });

  it('no longer shows the old name anywhere a player can see', () => {
    const visible = [
      readFileSync('index.html', 'utf8'),
      readFileSync('src/ui/screens/title.ts', 'utf8'),
    ];
    for (const text of visible) expect(text).not.toMatch(/Neta Brawls|'Neta'|'Brawls'/);
  });
});
