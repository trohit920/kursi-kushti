/**
 * Plays a captured gameplay image sequence (public/frames/<clip>/0001.jpg ...) with a zoom crop.
 * The crop centre and zoom come from a focus function, so a shot can follow the fighters' faces.
 */
import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame} from 'remotion';

/** Where to look inside the captured frame: centre in 0..1 of its width and height, and zoom >= 1. */
export interface Focus {
  cx: number;
  cy: number;
  zoom: number;
}

export type FocusFn = (sourceFrame: number) => Focus;

export interface FrameClipProps {
  clip: string;
  /** Number of frames the capture has. */
  frameCount: number;
  /** First source frame to show, 0-based. */
  from?: number;
  /** Source frames advanced per video frame; below 1 is slow motion. */
  rate?: number;
  focus?: FocusFn;
  /** CSS filter, for example a desaturated look. */
  filter?: string;
  /** Size of the box the clip fills, in pixels; defaults to the full 1920x1080 frame. */
  width?: number;
  height?: number;
  /** Width over height of the captured frames; defaults to 16:9. */
  aspect?: number;
}

const NO_ZOOM: Focus = {cx: 0.5, cy: 0.5, zoom: 1};

/** File path of one source frame, 0-based, clamped to the capture. */
export function framePath(clip: string, index: number, frameCount: number): string {
  const safe = Math.min(frameCount - 1, Math.max(0, Math.floor(index)));
  return `frames/${clip}/${String(safe + 1).padStart(4, '0')}.jpg`;
}

/** Pixel placement of the source image inside a box so the focus point is centred and the box stays covered. */
export function placeImage(
  focus: Focus,
  box: {width: number; height: number},
  aspect: number,
): {left: number; top: number; width: number; height: number} {
  const zoom = Math.max(1, focus.zoom);
  const width = Math.max(box.width, box.height * aspect) * zoom;
  const height = width / aspect;
  const clamp = (value: number, min: number) => Math.min(0, Math.max(min, value));
  return {
    left: clamp(box.width / 2 - focus.cx * width, box.width - width),
    top: clamp(box.height / 2 - focus.cy * height, box.height - height),
    width,
    height,
  };
}

export const FrameClip: React.FC<FrameClipProps> = ({
  clip,
  frameCount,
  from = 0,
  rate = 1,
  focus,
  filter,
  width = 1920,
  height = 1080,
  aspect = 16 / 9,
}) => {
  const frame = useCurrentFrame();
  const source = from + frame * rate;
  const placed = placeImage(focus ? focus(source) : NO_ZOOM, {width, height}, aspect);
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#000'}}>
      <Img
        src={staticFile(framePath(clip, source, frameCount))}
        style={{position: 'absolute', ...placed, maxWidth: 'none', filter}}
      />
    </AbsoluteFill>
  );
};
