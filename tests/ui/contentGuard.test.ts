import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ABOUT_LINE,
  DIFFICULTY_NAMES,
  DIFFICULTY_QUIPS,
  DISCLAIMER,
  LEADERBOARD_EMPTY,
  RESULT_QUIPS,
} from '../../src/ui/copy';
import { BANNED_WORDS, WORD_PATTERN } from '../core/contentWords';

const ROOT = join(__dirname, '..', '..');
const SRC_DIR = join(ROOT, 'src');
const EXACT_DISCLAIMER =
  'Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game.';
const OLD_DISCLAIMER_WORDING = ['Fictional satire', 'do not represent real people'];

/** Real full names and the party leader's own tokens that may not appear anywhere in src or the page. */
const REAL_NAMES = [
  'narendra modi',
  'amit shah',
  'nitin nabin',
  'rahul gandhi',
  'mallikarjun kharge',
  'akhilesh yadav',
  'arvind kejriwal',
  'abhijeet dipke',
  'tejashwi yadav',
  'nitish kumar',
  'mayawati',
  'chandrababu naidu',
  'eknath shinde',
  'uddhav thackeray',
  'stalin',
];

/** Lists every file under a directory whose name ends with one of the extensions. */
function listFiles(dir: string, extensions: readonly string[]): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listFiles(full, extensions);
    return extensions.some((ext) => full.endsWith(ext)) ? [full] : [];
  });
}

const PAGE_FILES = [...listFiles(SRC_DIR, ['.ts', '.css']), join(ROOT, 'index.html')];

describe('disclaimer', () => {
  it('is the exact owner-approved text', () => {
    expect(DISCLAIMER).toBe(EXACT_DISCLAIMER);
  });

  it('sits verbatim in the page footer, which the title and about screens show large', () => {
    const page = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const footer = /<footer>([\s\S]*?)<\/footer>/.exec(page)?.[1] ?? '';
    expect(footer).toContain(EXACT_DISCLAIMER);
    const css = readFileSync(join(SRC_DIR, 'ui', 'screens.css'), 'utf8');
    expect(css).toContain('body[data-screen="title"] footer');
    expect(css).toContain('body[data-screen="about"] footer');
  });

  it.each(OLD_DISCLAIMER_WORDING)('no longer appears in code, styles or the page: %s', (old) => {
    const offenders = PAGE_FILES.filter((file) => readFileSync(file, 'utf8').includes(old));
    expect(offenders).toEqual([]);
  });

  it('is not repeated in the about line, which names the game as a parody', () => {
    expect(ABOUT_LINE).not.toContain('invented');
    expect(ABOUT_LINE.toLowerCase()).toContain('parod');
  });
});

describe('content guardrails', () => {
  it.each(REAL_NAMES)('has no real name in src or the page: %s', (name) => {
    const offenders = PAGE_FILES.filter((file) =>
      readFileSync(file, 'utf8').toLowerCase().includes(name),
    );
    expect(offenders).toEqual([]);
  });

  it('keeps banned words out of the shared UI copy', () => {
    const lines = [
      ABOUT_LINE,
      LEADERBOARD_EMPTY,
      ...Object.values(DIFFICULTY_NAMES),
      ...Object.values(DIFFICULTY_QUIPS),
      ...Object.values(RESULT_QUIPS),
    ];
    const words = lines.flatMap((line) => line.toLowerCase().match(WORD_PATTERN) ?? []);
    expect(words.filter((word) => BANNED_WORDS.includes(word))).toEqual([]);
  });
});
