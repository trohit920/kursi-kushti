/**
 * The audio of one language cut: each shot's voiceover line placed at its shot start plus delay,
 * and the music bed ducked under speech so the voice stays clear.
 */
import React from 'react';
import {Audio, Sequence, staticFile} from 'remotion';
import enDurations from '../../public/vo/en/durations.json';
import hiDurations from '../../public/vo/hi/durations.json';
import {FPS, type Lang, SHOTS} from '../timeline/shots.ts';

/** Piper peaks at full scale; leave headroom. */
const VOICE_VOLUME = 0.85;
const MUSIC_FULL = 0.9;
/** About 10 dB down while someone speaks. */
const MUSIC_DUCKED = 0.28;
/** Ramp length into and out of a duck, in frames. */
const DUCK_RAMP = 6;

const DURATIONS: Record<Lang, Record<string, number>> = {en: enDurations, hi: hiDurations};

export interface Window {
  from: number;
  to: number;
}

/** Frame windows where the voice speaks in a language. */
export function speechWindows(lang: Lang): Window[] {
  return SHOTS.filter((shot) => shot.vo[lang] !== '').map((shot) => {
    const from = shot.start + shot.voDelay;
    return {from, to: from + Math.ceil((DURATIONS[lang][shot.id] ?? 0) * FPS)};
  });
}

/** Music volume at a frame: ducked inside speech, with short ramps at the edges. */
export function musicVolume(frame: number, windows: Window[]): number {
  let duck = 0;
  for (const {from, to} of windows) {
    const into = (frame - (from - DUCK_RAMP)) / DUCK_RAMP;
    const outOf = (to + DUCK_RAMP - frame) / DUCK_RAMP;
    duck = Math.max(duck, Math.min(1, into, outOf));
  }
  return MUSIC_FULL - (MUSIC_FULL - MUSIC_DUCKED) * Math.max(0, duck);
}

export const Soundtrack: React.FC<{lang: Lang}> = ({lang}) => {
  const windows = speechWindows(lang);
  return (
    <>
      <Audio src={staticFile('audio/music.wav')} volume={(frame) => musicVolume(frame, windows)} />
      {SHOTS.filter((shot) => shot.vo[lang] !== '').map((shot) => (
        <Sequence key={shot.id} from={shot.start + shot.voDelay} layout="none">
          <Audio src={staticFile(`vo/${lang}/${shot.id}.wav`)} volume={VOICE_VOLUME} />
        </Sequence>
      ))}
    </>
  );
};
