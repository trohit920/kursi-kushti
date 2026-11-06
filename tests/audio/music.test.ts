import { describe, expect, it } from 'vitest';
import {
  MAX_BPM,
  MAX_SEMITONE,
  MIN_BPM,
  noteHz,
  SCALE_SEMITONES,
  stepEvents,
  stepSeconds,
  stepTime,
  TRACK_IDS,
  TRACKS,
} from '../../src/audio/music';

describe.each(TRACK_IDS)('track %s', (id) => {
  const track = TRACKS[id];

  it('has every voice line the same length as the loop', () => {
    for (const line of [track.low, track.high, track.shaker]) {
      expect(line.length).toBe(track.steps);
      expect(line).toMatch(/^[.xX]+$/);
    }
    expect(track.bass.length).toBe(track.steps);
    expect(track.lead.length).toBe(track.steps);
  });

  it('keeps melodic notes in range and on the scale', () => {
    for (const note of [...track.bass, ...track.lead]) {
      if (note === null) continue;
      expect(note).toBeGreaterThanOrEqual(0);
      expect(note).toBeLessThanOrEqual(MAX_SEMITONE);
      expect(SCALE_SEMITONES).toContain(note % 12);
    }
  });

  it('has a tempo in the allowed range and a positive step length', () => {
    expect(track.bpm).toBeGreaterThanOrEqual(MIN_BPM);
    expect(track.bpm).toBeLessThanOrEqual(MAX_BPM);
    expect(stepSeconds(track)).toBeGreaterThan(0);
  });

  it('is deterministic and wraps at the loop length', () => {
    for (let step = 0; step < track.steps; step++) {
      expect(stepEvents(track, step)).toEqual(stepEvents(track, step + track.steps * 3));
    }
  });

  it('plays something on the first step and all velocities are in 0..1', () => {
    expect(stepEvents(track, 0).length).toBeGreaterThan(0);
    for (let step = 0; step < track.steps; step++) {
      for (const event of stepEvents(track, step)) {
        expect(event.velocity).toBeGreaterThan(0);
        expect(event.velocity).toBeLessThanOrEqual(1);
      }
    }
  });

  it('puts the loop end exactly one loop after its start, with no drift', () => {
    const loopSeconds = stepSeconds(track) * track.steps;
    expect(stepTime(track, 2, track.steps * 50) - 2).toBeCloseTo(loopSeconds * 50, 9);
  });
});

describe('noteHz', () => {
  it('doubles per octave', () => {
    expect(noteHz(110, 12)).toBeCloseTo(220, 6);
    expect(noteHz(110, 0)).toBe(110);
  });
});

it('menu and match variants differ', () => {
  expect(TRACKS.menu.bpm).not.toBe(TRACKS.match.bpm);
  expect(TRACKS.menu.low).not.toBe(TRACKS.match.low);
});
