// Three-second smoke-test composition: black card with white type and one Piper line per language.
import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile} from 'remotion';

export const TEST_CARD_FRAMES = 90;
const HINDI_START_FRAME = 45;
// Piper output is peak-normalised to full scale; leave headroom.
const VOICE_VOLUME = 0.8;
const TITLE_FONT_SIZE_PX = 180;

export const TestCard: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#000', justifyContent: 'center', alignItems: 'center'}}>
    <div
      style={{
        color: '#fff',
        fontFamily: 'Arial Black, Impact, sans-serif',
        fontSize: TITLE_FONT_SIZE_PX,
        letterSpacing: 8,
      }}
    >
      NETA BRAWLS
    </div>
    <Sequence from={0} durationInFrames={HINDI_START_FRAME}>
      <Audio src={staticFile('audio/test-en.wav')} volume={VOICE_VOLUME} />
    </Sequence>
    <Sequence from={HINDI_START_FRAME}>
      <Audio src={staticFile('audio/test-hi.wav')} volume={VOICE_VOLUME} />
    </Sequence>
  </AbsoluteFill>
);
