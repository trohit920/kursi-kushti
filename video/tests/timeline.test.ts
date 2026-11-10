// Timeline rules from SCRIPT.md: coverage, logo moments, verbatim final copy, and voiceover fit.
import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {coverageProblems, voFitProblems, voOverlapProblems} from '../src/timeline/check';
import {
  CORNER_LOGO_FROM,
  DISCLAIMER_EN,
  type Lang,
  SHOTS,
  TAGLINE,
  TOTAL_FRAMES,
  shotAt,
} from '../src/timeline/shots';

describe('timeline', () => {
  it('covers every frame exactly once', () => {
    expect(coverageProblems()).toEqual([]);
    expect(TOTAL_FRAMES).toBe(2700);
  });

  it('flags a gap', () => {
    const broken = SHOTS.map((shot, i) => (i === 3 ? {...shot, start: shot.start + 1} : shot));
    expect(coverageProblems(broken)).toHaveLength(1);
  });

  it('puts full logos at 0:03, 0:22, 1:08 and 1:26', () => {
    const logoStarts = SHOTS.filter((shot) => shot.logo !== null).map((shot) => shot.start);
    expect(logoStarts).toEqual([90, 660, 2040, 2580]);
    expect(CORNER_LOGO_FROM).toBe(180);
    expect(shotAt(90).logo).toBe('slam');
  });

  it('ends on the verbatim tagline and disclaimer in both languages', () => {
    const last = SHOTS[SHOTS.length - 1];
    expect(TAGLINE.en).toBe('The only campaign you can actually win.');
    expect(DISCLAIMER_EN).toBe(
      'Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game.',
    );
    expect(last.text.en).toContain(TAGLINE.en);
    expect(last.text.en).toContain(DISCLAIMER_EN);
    expect(last.text.hi).toContain(DISCLAIMER_EN);
    expect(last.end).toBe(TOTAL_FRAMES);
  });

  it('flags a line that starts over the previous one', () => {
    expect(voOverlapProblems('en', {'s11-devices': 10, 's12-six': 1}, [SHOTS[10], SHOTS[11]])).toHaveLength(1);
  });

  it('flags a line too long for its shot', () => {
    expect(voFitProblems('en', {'s02-logo': 9}, [SHOTS[1]])).toHaveLength(1);
    expect(voFitProblems('en', {'s02-logo': 1}, [SHOTS[1]])).toEqual([]);
  });

  for (const lang of ['en', 'hi'] as Lang[]) {
    const file = `public/vo/${lang}/durations.json`;
    it.runIf(existsSync(file))(`fits every ${lang} voiceover line inside its shot`, () => {
      const durations = JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>;
      expect(voFitProblems(lang, durations)).toEqual([]);
      expect(voOverlapProblems(lang, durations)).toEqual([]);
    });
  }
});
