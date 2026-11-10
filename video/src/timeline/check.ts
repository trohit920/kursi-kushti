/**
 * Pure checks on the shot timeline and voiceover timing, used by tests and the voiceover build.
 * Each returns a list of human-readable problems; an empty list means the check passed.
 */

import {FPS, type Lang, SHOTS, type Shot, TOTAL_FRAMES, VO_SPARE_SEC} from './shots.ts';

/** Shots must tile 0..TOTAL_FRAMES with no gaps or overlaps. */
export function coverageProblems(shots: Shot[] = SHOTS): string[] {
  const problems: string[] = [];
  let cursor = 0;
  for (const shot of shots) {
    if (shot.start !== cursor) problems.push(`${shot.id} starts at ${shot.start}, expected ${cursor}`);
    if (shot.end <= shot.start) problems.push(`${shot.id} is empty`);
    cursor = shot.end;
  }
  if (cursor !== TOTAL_FRAMES) problems.push(`timeline ends at ${cursor}, expected ${TOTAL_FRAMES}`);
  return problems;
}

/** Voiceover durations in seconds per shot id. */
export type Durations = Record<string, number>;

/** Every voiceover line must end at least VO_SPARE_SEC before its shot ends. */
export function voFitProblems(lang: Lang, durations: Durations, shots: Shot[] = SHOTS): string[] {
  const problems: string[] = [];
  for (const shot of shots) {
    if (shot.vo[lang] === '') continue;
    const seconds = durations[shot.id];
    if (seconds === undefined) {
      problems.push(`${shot.id}: no ${lang} voiceover duration`);
      continue;
    }
    const available = (shot.end - shot.start - shot.voDelay) / FPS - VO_SPARE_SEC;
    if (seconds > available) {
      problems.push(`${shot.id}: ${lang} line is ${seconds.toFixed(2)} s, room ${available.toFixed(2)} s`);
    }
  }
  return problems;
}

/** No voiceover line may start before the previous line has finished. */
export function voOverlapProblems(lang: Lang, durations: Durations, shots: Shot[] = SHOTS): string[] {
  const problems: string[] = [];
  let previousEnd = 0;
  let previousId = '';
  for (const shot of shots) {
    if (shot.vo[lang] === '') continue;
    const start = shot.start + shot.voDelay;
    if (start < previousEnd) problems.push(`${shot.id}: ${lang} line starts before ${previousId} ends`);
    previousEnd = start + Math.ceil((durations[shot.id] ?? 0) * FPS);
    previousId = shot.id;
  }
  return problems;
}
