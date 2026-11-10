/**
 * The game's visual identity for the video: its palette, fonts and the two-part logo.
 * Colours and the logo shape follow the game's own title screen (src/ui/styles.css, screens.css).
 */
import React from 'react';
import type {Lang} from '../timeline/shots.ts';

export const INK = '#17121f';
export const PAPER = '#fff6e0';
export const PURPLE = '#5b2a9d';
export const TEAL = '#19a7a0';
export const MAGENTA = '#d6287f';
export const MARIGOLD = '#ffbe2e';

export const DISPLAY_FONT = 'Impact, Haettenschweiler, "Arial Black", sans-serif';
export const BODY_FONT = '"Segoe UI", "Trebuchet MS", sans-serif';
/** Devanagari-capable system font on Windows, with Noto as a fallback. */
export const HINDI_FONT = '"Nirmala UI", "Noto Sans Devanagari", "Mangal", sans-serif';

/** Display font for headline type in a language. */
export function headlineFont(lang: Lang): string {
  return lang === 'hi' ? HINDI_FONT : DISPLAY_FONT;
}

/** The NETA / BRAWLS logo at a given font size in pixels. */
export const Logo: React.FC<{size: number}> = ({size}) => (
  <div
    style={{
      display: 'inline-flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      fontFamily: DISPLAY_FONT,
      fontSize: size,
      letterSpacing: '0.015em',
      lineHeight: 0.92,
      textTransform: 'uppercase',
      transform: 'rotate(-3deg)',
    }}
  >
    <span
      style={{
        color: MARIGOLD,
        WebkitTextStroke: `0.035em ${INK}`,
        paintOrder: 'stroke fill',
        textShadow: `0.05em 0.05em 0 ${INK}`,
      }}
    >
      Neta
    </span>
    <span
      style={{
        marginTop: '0.02em',
        marginLeft: '0.3em',
        padding: '0.03em 0.16em 0.02em',
        background: MAGENTA,
        boxShadow: `0.06em 0.06em 0 ${INK}`,
        color: PAPER,
        transform: 'skewX(-7deg)',
      }}
    >
      Brawls
    </span>
  </div>
);
