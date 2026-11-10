/**
 * Type-led scenes with no gameplay: the cold-open podium, the logo slam, the logo return,
 * word-by-word type lines, the three colour blocks, and the final card with tagline and disclaimer.
 */
import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {CALL_TO_ACTION, DISCLAIMER, DISCLAIMER_EN, type Lang, TAGLINE} from '../timeline/shots.ts';
import {BODY_FONT, headlineFont, HINDI_FONT, INK, Logo, MAGENTA, MARIGOLD, PAPER, PURPLE, TEAL} from './brand.tsx';

const clampOpts = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Black stage, one spotlight on an empty podium microphone. */
export const Podium: React.FC = () => {
  const frame = useCurrentFrame();
  const light = interpolate(frame, [0, 30], [0, 1], clampOpts);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <AbsoluteFill
        style={{
          opacity: light,
          background: 'radial-gradient(ellipse 22% 60% at 50% 60%, rgba(255,240,210,0.32), rgba(0,0,0,0) 70%)',
        }}
      />
      <svg width="1920" height="1080" style={{position: 'absolute', opacity: light}}>
        <rect x="900" y="620" width="120" height="360" rx="6" fill="#2a2433" />
        <rect x="860" y="600" width="200" height="34" rx="6" fill="#3a3346" />
        <line x1="960" y1="600" x2="960" y2="470" stroke="#8d8798" strokeWidth="8" />
        <path d="M960 470 Q 990 440 1010 420" stroke="#8d8798" strokeWidth="6" fill="none" />
        <ellipse cx="1018" cy="410" rx="22" ry="34" fill="#4b4558" transform="rotate(35 1018 410)" />
      </svg>
    </AbsoluteFill>
  );
};

/** The logo slamming in from large to its size, used at 0:03, 0:22, 1:08. */
export const LogoSlam: React.FC<{background?: string}> = ({background = '#000'}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame, fps, config: {damping: 12, stiffness: 180}});
  const scale = interpolate(pop, [0, 1], [2.6, 1]);
  return (
    <AbsoluteFill style={{backgroundColor: background, justifyContent: 'center', alignItems: 'center'}}>
      <div style={{transform: `scale(${scale})`, opacity: Math.min(1, frame / 3)}}>
        <Logo size={250} />
      </div>
    </AbsoluteFill>
  );
};

/** Small logo in the top-right corner. */
export const CornerLogo: React.FC = () => (
  <div style={{position: 'absolute', top: 34, right: 54, opacity: 0.92}}>
    <Logo size={46} />
  </div>
);

/** One big line of type that pops in at its cue and stays until the next replaces it. */
export const TypeLines: React.FC<{lines: string[]; cues: number[]; lang: Lang; size?: number; low?: boolean}> = ({
  lines,
  cues,
  lang,
  size = 170,
  low = false,
}) => {
  const frame = useCurrentFrame();
  const index = cues.filter((cue) => frame >= cue).length - 1;
  if (index < 0) return null;
  const local = frame - cues[index];
  return (
    <AbsoluteFill style={{justifyContent: low ? 'flex-end' : 'center', alignItems: 'center', paddingBottom: low ? 70 : 0}}>
      <div
        style={{
          fontFamily: headlineFont(lang),
          fontWeight: lang === 'hi' ? 700 : 400,
          fontSize: size,
          color: PAPER,
          textShadow: '0 6px 30px rgba(0,0,0,0.8)',
          transform: `scale(${interpolate(local, [0, 6], [1.15, 1], clampOpts)})`,
          opacity: interpolate(local, [0, 4], [0, 1], clampOpts),
          textAlign: 'center',
          padding: '0 80px',
        }}
      >
        {lines[index]}
      </div>
    </AbsoluteFill>
  );
};

const BLOCK_COLOURS = [PURPLE, MARIGOLD, TEAL];

/** Three colour blocks, one line each, sliding in on their cues. */
export const ColourBlocks: React.FC<{lines: string[]; cues: number[]; lang: Lang}> = ({lines, cues, lang}) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: '#000', flexDirection: 'row'}}>
      {lines.map((line, i) => {
        const shown = interpolate(frame, [cues[i], cues[i] + 8], [0, 1], clampOpts);
        return (
          <div
            key={line}
            style={{
              flex: 1,
              backgroundColor: BLOCK_COLOURS[i],
              transform: `translateY(${(1 - shown) * 110}%)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 40,
              fontFamily: headlineFont(lang),
              fontWeight: lang === 'hi' ? 700 : 400,
              fontSize: lang === 'hi' ? 84 : 92,
              color: i === 1 ? INK : PAPER,
              textAlign: 'center',
              lineHeight: 1.15,
            }}
          >
            {line}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** The blocks collapse into white light, and the logo returns full size. */
export const OneGame: React.FC = () => {
  const frame = useCurrentFrame();
  const flash = interpolate(frame, [0, 4, 18], [1, 1, 0], clampOpts);
  return (
    <AbsoluteFill>
      <LogoSlam background={INK} />
      <AbsoluteFill style={{backgroundColor: '#fff', opacity: flash}} />
    </AbsoluteFill>
  );
};

/** Final card: logo, tagline, call to action, then the disclaimer (English too in the Hindi cut). */
export const FinalCard: React.FC<{lang: Lang}> = ({lang}) => {
  const frame = useCurrentFrame();
  const fade = (from: number) => interpolate(frame, [from, from + 8], [0, 1], clampOpts);
  const lineFont = lang === 'hi' ? HINDI_FONT : BODY_FONT;
  return (
    <AbsoluteFill style={{backgroundColor: INK, alignItems: 'center', paddingTop: 110}}>
      <Logo size={190} />
      <div style={{marginTop: 70, opacity: fade(8), fontFamily: lineFont, fontWeight: 700, fontSize: 64, color: MARIGOLD}}>
        {TAGLINE[lang]}
      </div>
      <div style={{marginTop: 26, opacity: fade(40), fontFamily: lineFont, fontSize: 44, color: PAPER}}>
        {CALL_TO_ACTION[lang]}
      </div>
      <div
        style={{
          position: 'absolute',
          bottom: 48,
          width: 1500,
          textAlign: 'center',
          opacity: fade(50),
          fontFamily: lineFont,
          fontSize: 30,
          lineHeight: 1.5,
          color: 'rgba(255,246,224,0.85)',
        }}
      >
        {lang === 'hi' ? (
          <>
            <div>{DISCLAIMER.hi}</div>
            <div style={{fontFamily: BODY_FONT}}>{DISCLAIMER_EN}</div>
          </>
        ) : (
          DISCLAIMER.en
        )}
      </div>
      <div style={{position: 'absolute', top: 0, left: 0, right: 0, height: 10, backgroundColor: MAGENTA}} />
    </AbsoluteFill>
  );
};
