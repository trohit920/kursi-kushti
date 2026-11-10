// Declares every Remotion composition in this project with its format constants.
import React from 'react';
import {Composition} from 'remotion';
import {TestCard, TEST_CARD_FRAMES} from './TestCard';

export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
export const VIDEO_FPS = 30;

export const Root: React.FC = () => (
  <Composition
    id="TestCard"
    component={TestCard}
    durationInFrames={TEST_CARD_FRAMES}
    fps={VIDEO_FPS}
    width={VIDEO_WIDTH}
    height={VIDEO_HEIGHT}
  />
);
