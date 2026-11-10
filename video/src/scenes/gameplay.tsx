/**
 * Scenes built from captured gameplay: tracked fight shots, the talking-heads montage, the roster,
 * the other match types, the devices shot, and the six leaders side by side.
 */
import React from 'react';
import {AbsoluteFill, interpolate, Sequence, useCurrentFrame} from 'remotion';
import focusData from '../timeline/focus.json';
import type {Lang} from '../timeline/shots.ts';
import {headlineFont, INK, MAGENTA, MARIGOLD, PAPER} from './brand.tsx';
import {type Focus, FrameClip} from './FrameClip.tsx';

const TRACKS = focusData as unknown as Record<string, [number, number, number][]>;
/** The phone capture is 2532x1170. */
const PHONE_ASPECT = 2532 / 1170;
const clampOpts = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** The six featured fighters, alternating parties. */
export const SIX = ['mody', 'rahool', 'shaw', 'kejri', 'akhil', 'maya'];

/** Focus function that follows a clip's logged crop track. */
export function tracked(clip: string, zoomScale = 1): (source: number) => Focus {
  const track = TRACKS[clip];
  return (source) => {
    const [cx, cy, zoom] = track[Math.min(track.length - 1, Math.max(0, Math.floor(source)))];
    return {cx, cy, zoom: zoom * zoomScale};
  };
}

interface TrackedProps {
  clip: string;
  from?: number;
  rate?: number;
  zoomScale?: number;
  filter?: string;
  width?: number;
  height?: number;
}

/** A captured clip that follows its crop track. */
export const Tracked: React.FC<TrackedProps> = ({clip, zoomScale = 1, ...rest}) => (
  <FrameClip clip={clip} frameCount={TRACKS[clip].length} focus={tracked(clip, zoomScale)} {...rest} />
);

/** Big match-type title that slams in, then settles to the lower left. */
export const MatchTitle: React.FC<{title: string; lang: Lang}> = ({title, lang}) => {
  const frame = useCurrentFrame();
  const settle = interpolate(frame, [40, 52], [0, 1], clampOpts);
  return (
    <div
      style={{
        position: 'absolute',
        left: interpolate(settle, [0, 1], [960, 70]),
        top: interpolate(settle, [0, 1], [430, 930]),
        transform: `translate(${interpolate(settle, [0, 1], [-50, 0])}%, 0) scale(${interpolate(frame, [0, 6], [1.6, 1], clampOpts)})`,
        transformOrigin: 'left center',
        fontFamily: headlineFont(lang),
        fontWeight: lang === 'hi' ? 700 : 400,
        fontSize: interpolate(settle, [0, 1], [190, 76]),
        color: MARIGOLD,
        WebkitTextStroke: `0.03em ${INK}`,
        paintOrder: 'stroke fill',
        textShadow: `0.05em 0.05em 0 ${INK}`,
        whiteSpace: 'nowrap',
      }}
    >
      {title}
    </div>
  );
};

/** A fight shot: the tracked clip, skipping the game's FIGHT callout, with the title on top. */
export const FightShot: React.FC<{clip: string; title: string; lang: Lang}> = ({clip, title, lang}) => (
  <AbsoluteFill>
    <Tracked clip={clip} from={30} />
    <MatchTitle title={title} lang={lang} />
  </AbsoluteFill>
);

/** Fight 3: real time, then the super windup in slow motion, then the impact at full speed. */
export const NoMansShot: React.FC<{title: string; lang: Lang}> = ({title, lang}) => (
  <AbsoluteFill>
    <Sequence durationInFrames={240}>
      <Tracked clip="fight-nomans" from={20} />
    </Sequence>
    <Sequence from={240} durationInFrames={60}>
      <Tracked clip="fight-nomans" from={300} rate={0.7} zoomScale={1.1} />
    </Sequence>
    <Sequence from={300}>
      <Tracked clip="fight-nomans" from={343} />
    </Sequence>
    <Sequence durationInFrames={240}>
      <MatchTitle title={title} lang={lang} />
    </Sequence>
  </AbsoluteFill>
);

/** Desaturated close-ups of the six, 40 frames each, under the type lines. */
export const TalkMontage: React.FC = () => (
  <AbsoluteFill>
    {SIX.map((id, i) => (
      <Sequence key={id} from={i * 40} durationInFrames={40}>
        <Tracked clip={`closeup-${id}`} from={20} filter="grayscale(0.85) brightness(0.45) contrast(1.1)" />
      </Sequence>
    ))}
  </AbsoluteFill>
);

/** One fighter's portrait cropped to a column. */
const Portrait: React.FC<{id: string; width: number; height: number; zoomScale?: number}> = ({id, ...rest}) => (
  <Tracked clip={`closeup-${id}`} {...rest} />
);

/** The real select screen, then a push into the six faces. */
export const RosterShot: React.FC = () => {
  const frame = useCurrentFrame();
  const push = interpolate(frame, [90, 180], [1, 1.12], clampOpts);
  return (
    <AbsoluteFill style={{backgroundColor: INK}}>
      <Sequence durationInFrames={90}>
        <FrameClip clip="roster" frameCount={TRACKS.roster.length} />
      </Sequence>
      <Sequence from={90}>
        <AbsoluteFill style={{flexDirection: 'row', flexWrap: 'wrap', transform: `scale(${push})`}}>
          {SIX.map((id) => (
            <div key={id} style={{width: 640, height: 540, position: 'relative', overflow: 'hidden'}}>
              <Portrait id={id} width={640} height={540} zoomScale={0.85} />
            </div>
          ))}
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};

/** Logo flash is drawn by the caller; this plays the three other match types on their cues. */
export const MoreTypes: React.FC<{cues: number[]}> = ({cues}) => {
  const clips = ['arena-rally', 'arena-lastman', 'arena-tournament'];
  return (
    <AbsoluteFill>
      {clips.map((clip, i) => (
        <Sequence key={clip} from={cues[i]} durationInFrames={(cues[i + 1] ?? 180) - cues[i]}>
          <Tracked clip={clip} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

/** A generic laptop and a generic phone, both playing the game, with the line of type below. */
export const DevicesShot: React.FC<{line: string; lang: Lang}> = ({line, lang}) => {
  const frame = useCurrentFrame();
  const rise = interpolate(frame, [0, 12], [60, 0], clampOpts);
  return (
    <AbsoluteFill style={{backgroundColor: INK}}>
      <div style={{position: 'absolute', left: 120, top: 150 + rise, width: 1040, height: 585}}>
        <div style={{position: 'absolute', inset: 0, border: '18px solid #2c2734', borderRadius: 22, overflow: 'hidden'}}>
          <FrameClip clip="fight-tlc" frameCount={TRACKS['fight-tlc'].length} from={150} width={1004} height={549} />
        </div>
        <div style={{position: 'absolute', left: -70, right: -70, top: 585, height: 36, background: '#3a3346', borderRadius: '0 0 30px 30px'}} />
      </div>
      <div style={{position: 'absolute', left: 1240, top: 250 + rise * 1.4, width: 580, height: 268}}>
        <div style={{position: 'absolute', inset: 0, border: '14px solid #2c2734', borderRadius: 46, overflow: 'hidden'}}>
          <FrameClip
            clip="phone"
            frameCount={TRACKS.phone.length}
            from={20}
            width={552}
            height={240}
            aspect={PHONE_ASPECT}
          />
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          bottom: 120,
          width: '100%',
          textAlign: 'center',
          fontFamily: headlineFont(lang),
          fontWeight: lang === 'hi' ? 700 : 400,
          fontSize: 84,
          color: PAPER,
          opacity: interpolate(frame, [10, 20], [0, 1], clampOpts),
        }}
      >
        {line}
      </div>
    </AbsoluteFill>
  );
};

/** All six side by side, each sliding in, on a magenta stage line. */
export const SixShot: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: INK, flexDirection: 'row'}}>
      {SIX.map((id, i) => {
        const shown = interpolate(frame, [i * 6, i * 6 + 14], [0, 1], clampOpts);
        return (
          <div
            key={id}
            style={{
              width: 320,
              height: 1080,
              position: 'relative',
              overflow: 'hidden',
              opacity: shown,
              transform: `translateY(${(1 - shown) * 80}px)`,
              borderRight: i < 5 ? `4px solid ${INK}` : undefined,
            }}
          >
            <Portrait id={id} width={320} height={1080} zoomScale={0.8} />
          </div>
        );
      })}
      <div style={{position: 'absolute', bottom: 0, left: 0, right: 0, height: 14, backgroundColor: MAGENTA}} />
    </AbsoluteFill>
  );
};
