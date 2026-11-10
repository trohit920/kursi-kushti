/**
 * The full 90-second intro for one language: every shot from the timeline placed in its frame range,
 * the corner logo between the logo moments, and the soundtrack.
 */
import React from 'react';
import {AbsoluteFill, Sequence} from 'remotion';
import {
  ColourBlocks,
  CornerLogo,
  FinalCard,
  LogoSlam,
  OneGame,
  Podium,
  TypeLines,
} from './scenes/cards.tsx';
import {DevicesShot, FightShot, MoreTypes, NoMansShot, RosterShot, SixShot, TalkMontage} from './scenes/gameplay.tsx';
import {Soundtrack} from './scenes/Soundtrack.tsx';
import {LINE_CUES} from './timeline/cues.ts';
import {CORNER_LOGO_FROM, CORNER_LOGO_UNTIL, type Lang, SHOTS, type Shot} from './timeline/shots.ts';

/** Frames the logo flash holds at the start of the "more types" shot. */
const FLASH_FRAMES = 12;

/** Cues relative to a shot's start. */
function localCues(shot: Shot): number[] {
  return (LINE_CUES[shot.id] ?? []).map((cue) => cue - shot.start);
}

/** The picture of one shot. */
const ShotPicture: React.FC<{shot: Shot; lang: Lang}> = ({shot, lang}) => {
  const text = shot.text[lang];
  switch (shot.id) {
    case 's01-podium':
      return <Podium />;
    case 's02-logo':
      return <LogoSlam />;
    case 's03-talk':
      return (
        <AbsoluteFill>
          <TalkMontage />
          <TypeLines lines={text} cues={localCues(shot)} lang={lang} />
        </AbsoluteFill>
      );
    case 's04-three':
      return <ColourBlocks lines={text} cues={localCues(shot)} lang={lang} />;
    case 's05-one-game':
      return <OneGame />;
    case 's06-roster':
      return (
        <AbsoluteFill>
          <RosterShot />
          <Sequence from={90}>
            <TypeLines lines={text} cues={[0]} lang={lang} size={150} />
          </Sequence>
        </AbsoluteFill>
      );
    case 's07-classic':
      return <FightShot clip="fight-classic" title={text[0]} lang={lang} />;
    case 's08-tlc':
      return <FightShot clip="fight-tlc" title={text[0]} lang={lang} />;
    case 's09-nomans':
      return <NoMansShot title={text[0]} lang={lang} />;
    case 's10-more':
      return (
        <AbsoluteFill>
          <MoreTypes cues={localCues(shot)} />
          <TypeLines lines={text} cues={localCues(shot)} lang={lang} size={130} low />
          <Sequence durationInFrames={FLASH_FRAMES}>
            <LogoSlam />
          </Sequence>
        </AbsoluteFill>
      );
    case 's11-devices':
      return <DevicesShot line={text[0]} lang={lang} />;
    case 's12-six':
      return <SixShot />;
    default:
      return <FinalCard lang={lang} />;
  }
};

/** Shots where a full-size logo is on screen, so the corner logo hides. */
const FULL_LOGO_SHOTS = new Set(['s05-one-game']);

export const Intro: React.FC<{lang: Lang}> = ({lang}) => (
  <AbsoluteFill style={{backgroundColor: '#000'}}>
    {SHOTS.map((shot) => (
      <Sequence key={shot.id} from={shot.start} durationInFrames={shot.end - shot.start}>
        <ShotPicture shot={shot} lang={lang} />
        {shot.start >= CORNER_LOGO_FROM && shot.start < CORNER_LOGO_UNTIL && !FULL_LOGO_SHOTS.has(shot.id) ? (
          <Sequence from={shot.id === 's10-more' ? FLASH_FRAMES : 0} layout="none">
            <CornerLogo />
          </Sequence>
        ) : null}
      </Sequence>
    ))}
    <Soundtrack lang={lang} />
  </AbsoluteFill>
);
