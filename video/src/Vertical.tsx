/**
 * 9:16 social cut (Reels, Shorts, X) of a finished 16:9 intro: whole shots from the master, the picture
 * centred on a blurred, zoomed copy of itself, with the logo above and the game's address below.
 * Segments are whole shots of the master so no voiceover line is cut in the middle.
 */
import React from 'react';
import {AbsoluteFill, OffthreadVideo, Sequence, staticFile} from 'remotion';
import {BODY_FONT, HINDI_FONT, INK, Logo, MARIGOLD, PAPER} from './scenes/brand.tsx';
import type {Lang} from './timeline/shots.ts';

export const VERTICAL_WIDTH = 1080;
export const VERTICAL_HEIGHT = 1920;

/** A piece of the master, in master frames [from, to). */
export interface Segment {
  from: number;
  to: number;
}

/** Logo slam, the three fights, and the final card (its line starts 30 frames early, at 2550). */
export const VERTICAL_SEGMENTS: readonly Segment[] = [
  {from: 90, to: 180},
  {from: 960, to: 1320},
  {from: 1320, to: 1680},
  {from: 1680, to: 2040},
  {from: 2550, to: 2700},
];

/** Total length of the vertical cut in frames. */
export function verticalFrames(segments: readonly Segment[] = VERTICAL_SEGMENTS): number {
  return segments.reduce((sum, segment) => sum + segment.to - segment.from, 0);
}

/** Where each segment starts in the vertical cut. */
export function segmentStarts(segments: readonly Segment[] = VERTICAL_SEGMENTS): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const segment of segments) {
    starts.push(cursor);
    cursor += segment.to - segment.from;
  }
  return starts;
}

/** Height of the sharp 16:9 picture when it spans the full width of the vertical frame. */
const PICTURE_HEIGHT = Math.round((VERTICAL_WIDTH * 9) / 16);
const BLUR_PX = 28;
const CALL_TO_ACTION: Record<Lang, string> = {
  en: 'Play free in your browser',
  hi: 'ब्राउज़र में मुफ़्त खेलें',
};
const ADDRESS = 'kursikushti.pages.dev';

/** One master segment: blurred cover behind, the sharp picture across the middle. */
const SegmentPicture: React.FC<{src: string; from: number}> = ({src, from}) => (
  <AbsoluteFill>
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <OffthreadVideo
        src={src}
        startFrom={from}
        muted
        style={{
          position: 'absolute',
          height: '100%',
          left: '50%',
          transform: 'translateX(-50%) scale(1.15)',
          filter: `blur(${BLUR_PX}px) brightness(0.55)`,
        }}
      />
    </AbsoluteFill>
    <div style={{position: 'absolute', top: (VERTICAL_HEIGHT - PICTURE_HEIGHT) / 2, width: '100%', height: PICTURE_HEIGHT}}>
      <OffthreadVideo src={src} startFrom={from} style={{width: '100%', height: '100%'}} />
    </div>
  </AbsoluteFill>
);

export const Vertical: React.FC<{lang: Lang}> = ({lang}) => {
  const src = staticFile(`masters/kursi-kushti-intro-${lang}.mp4`);
  const starts = segmentStarts();
  return (
    <AbsoluteFill style={{backgroundColor: INK}}>
      {VERTICAL_SEGMENTS.map((segment, i) => (
        <Sequence key={segment.from} from={starts[i]} durationInFrames={segment.to - segment.from}>
          <SegmentPicture src={src} from={segment.from} />
        </Sequence>
      ))}
      {/* The first and last segments already show the logo full size, so the top logo covers only the fights. */}
      <Sequence from={starts[1]} durationInFrames={starts[starts.length - 1] - starts[1]} layout="none">
        <div style={{position: 'absolute', top: 150, width: '100%', display: 'flex', justifyContent: 'center'}}>
          <Logo size={150} />
        </div>
      </Sequence>
      <div
        style={{
          position: 'absolute',
          bottom: 230,
          width: '100%',
          textAlign: 'center',
          fontFamily: lang === 'hi' ? HINDI_FONT : BODY_FONT,
          fontWeight: 700,
          color: PAPER,
          textShadow: `0 4px 18px ${INK}`,
        }}
      >
        <div style={{fontSize: 54}}>{CALL_TO_ACTION[lang]}</div>
        <div style={{fontSize: 64, color: MARIGOLD, fontFamily: BODY_FONT, marginTop: 10}}>{ADDRESS}</div>
      </div>
    </AbsoluteFill>
  );
};
