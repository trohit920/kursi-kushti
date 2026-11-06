/**
 * Pattern tables for the original looping tracks, plus the pure helpers that read them. A track is a
 * grid of sixteenth-note steps: two dhol-like drum lines, a shaker, a bass motif and a lead motif on a
 * minor pentatonic scale. Nothing here touches Web Audio, so loop length and note range are tested.
 */

/** The two tracks: slower and sparser for menus, driving for matches. */
export type TrackId = 'menu' | 'match';

/** Every track id. */
export const TRACK_IDS: readonly TrackId[] = ['menu', 'match'];

/** A voice a step can trigger. */
export type StepVoice = 'dholLow' | 'dholHigh' | 'shaker' | 'bass' | 'lead';

/** One sound a step asks for; hz is set for the melodic voices only. */
export interface StepEvent {
  voice: StepVoice;
  /** Loudness in 0..1. */
  velocity: number;
  hz: number | null;
}

/** A track as data. Drum lines use '.' for a rest, 'x' for a normal hit and 'X' for an accent. */
export interface TrackPattern {
  id: TrackId;
  /** Beats per minute; a step is a sixteenth, so four steps make a beat. */
  bpm: number;
  /** Steps in one full loop. */
  steps: number;
  low: string;
  high: string;
  shaker: string;
  /** Semitones above bassRootHz per step, or null for a rest. */
  bass: readonly (number | null)[];
  /** Semitones above leadRootHz per step, or null for a rest. */
  lead: readonly (number | null)[];
}

/** Root of the bass line: A1, in Hz. */
export const BASS_ROOT_HZ = 55;
/** Root of the lead line: A3, in Hz. */
export const LEAD_ROOT_HZ = 220;
/** Highest semitone offset a melodic line may use (two octaves). */
export const MAX_SEMITONE = 24;
/** Allowed pitch classes: the minor pentatonic scale (0, 3, 5, 7, 10). */
export const SCALE_SEMITONES: readonly number[] = [0, 3, 5, 7, 10];
/** Slowest and fastest tempo a track may have. */
export const MIN_BPM = 60;
export const MAX_BPM = 180;

const STEPS_PER_BEAT = 4;
const SECONDS_PER_MINUTE = 60;
const SEMITONES_PER_OCTAVE = 12;
const NORMAL_VELOCITY = 0.6;
const ACCENT_VELOCITY = 1;
const BASS_VELOCITY = 0.8;
const LEAD_VELOCITY = 0.5;
const REST_TOKEN = '.';

/** Reads a space-separated line where '.' is a rest and a number is a semitone offset. */
function parseNotes(line: string): (number | null)[] {
  return line.split(' ').map((token) => (token === REST_TOKEN ? null : Number(token)));
}

const MATCH_TRACK: TrackPattern = {
  id: 'match',
  bpm: 132,
  steps: 32,
  low: 'X..x..x.X.....x.X..x..x.X.x...x.',
  high: '..x...x...x.x.x...x...x...x.x.x.',
  shaker: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
  bass: parseNotes('0 . . 0 . . 3 . 0 . . . 5 . 3 . 0 . . 0 . . 7 . 5 . 3 . 0 . . 10'),
  lead: parseNotes('. . . . . . . . . . 12 . . . 15 . . . . . . . . . . . 17 . 15 . 12 .'),
};

const MENU_TRACK: TrackPattern = {
  id: 'menu',
  bpm: 96,
  steps: 32,
  low: 'X.......x.......X.......x...x...',
  high: '....x.......x.......x.......x.x.',
  shaker: '..x...x...x...x...x...x...x...x.',
  bass: parseNotes('0 . . . . . . . 5 . . . 3 . . . 0 . . . . . . . 7 . . . 5 . . .'),
  lead: parseNotes('12 . . 15 . . 17 . 19 . . . 17 . 15 . 12 . . 15 . . 19 . 22 . . . 19 . 17 .'),
};

/** The track table. */
export const TRACKS: Readonly<Record<TrackId, TrackPattern>> = {
  menu: MENU_TRACK,
  match: MATCH_TRACK,
};

/** Seconds one step lasts. */
export function stepSeconds(track: TrackPattern): number {
  return SECONDS_PER_MINUTE / track.bpm / STEPS_PER_BEAT;
}

/** Audio-clock time of a step counted from the start, as a product so rounding never accumulates. */
export function stepTime(track: TrackPattern, startTime: number, step: number): number {
  return startTime + step * stepSeconds(track);
}

/** Frequency of a semitone offset above a root. */
export function noteHz(rootHz: number, semitones: number): number {
  return rootHz * 2 ** (semitones / SEMITONES_PER_OCTAVE);
}

/** Velocity for one drum character, or null for a rest. */
function drumVelocity(line: string, index: number): number | null {
  const mark = line.charAt(index);
  if (mark === 'X') return ACCENT_VELOCITY;
  return mark === 'x' ? NORMAL_VELOCITY : null;
}

/** The sounds that start on a step; the step counts past the loop and wraps. */
export function stepEvents(track: TrackPattern, step: number): StepEvent[] {
  const index = step % track.steps;
  const events: StepEvent[] = [];
  const drums: Array<[StepVoice, string]> = [
    ['dholLow', track.low],
    ['dholHigh', track.high],
    ['shaker', track.shaker],
  ];
  for (const [voice, line] of drums) {
    const velocity = drumVelocity(line, index);
    if (velocity !== null) events.push({ voice, velocity, hz: null });
  }
  const bass = track.bass[index];
  if (bass !== null && bass !== undefined) {
    events.push({ voice: 'bass', velocity: BASS_VELOCITY, hz: noteHz(BASS_ROOT_HZ, bass) });
  }
  const lead = track.lead[index];
  if (lead !== null && lead !== undefined) {
    events.push({ voice: 'lead', velocity: LEAD_VELOCITY, hz: noteHz(LEAD_ROOT_HZ, lead) });
  }
  return events;
}
