// Declares every Remotion composition in this project with its format constants.
import React from 'react';
import {Composition} from 'remotion';
import {Intro} from './Intro.tsx';
import {TestCard, TEST_CARD_FRAMES} from './TestCard';
import {Vertical, VERTICAL_HEIGHT, VERTICAL_WIDTH, verticalFrames} from './Vertical.tsx';
import {TOTAL_FRAMES} from './timeline/shots.ts';

export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
export const VIDEO_FPS = 30;

export const Root: React.FC = () => (
  <>
    <Composition id="IntroEn" component={Intro} defaultProps={{lang: 'en' as const}} durationInFrames={TOTAL_FRAMES} fps={VIDEO_FPS} width={VIDEO_WIDTH} height={VIDEO_HEIGHT} />
    <Composition id="IntroHi" component={Intro} defaultProps={{lang: 'hi' as const}} durationInFrames={TOTAL_FRAMES} fps={VIDEO_FPS} width={VIDEO_WIDTH} height={VIDEO_HEIGHT} />
    <Composition id="VerticalEn" component={Vertical} defaultProps={{lang: 'en' as const}} durationInFrames={verticalFrames()} fps={VIDEO_FPS} width={VERTICAL_WIDTH} height={VERTICAL_HEIGHT} />
    <Composition id="VerticalHi" component={Vertical} defaultProps={{lang: 'hi' as const}} durationInFrames={verticalFrames()} fps={VIDEO_FPS} width={VERTICAL_WIDTH} height={VERTICAL_HEIGHT} />
    <Composition
    id="TestCard"
    component={TestCard}
    durationInFrames={TEST_CARD_FRAMES}
    fps={VIDEO_FPS}
    width={VIDEO_WIDTH}
    height={VIDEO_HEIGHT}
  />
  </>
);
