import type Phaser from 'phaser';
import { getVisualQualityProfile } from '../config/visualQuality';
import { UI_FONT_DISPLAY, UI_FONT_LABEL, UI_FONT_MONO } from '../utils/uiFonts';

export const NEON = {
  cyan: 0x5bd8ff,
  cyanBright: 0xbff6ff,
  panel: 0x030a18,
  teal: 0x58f0d8,
  red: 0xff756f,
  amber: 0xffc36e,
  gold: 0xffd27a,
  /** Unlit glass: the body of every panel and ghost button. */
  glass: 0x0a1c36,
  keyEdge: 0x476a85,
  keyLabel: 0xd9eeff,
  /** Text and icons that sit on a solid accent fill. */
  ink: 0x021020,
} as const;

export const NEON_TEXT = {
  title: '#f4fdff',
  titleGlow: '#5bd8ff',
  primary: '#f6feff',
  secondary: '#b9d7f2',
  cyan: '#5bd8ff',
  gold: '#ffd27a',
} as const;

export const NEON_FONT = {
  /** Titles and big numerals. */
  display: UI_FONT_DISPLAY,
  /** Labels, buttons and body copy. */
  label: UI_FONT_LABEL,
  /** Tabular readouts only: scores, credits, percentages. */
  mono: UI_FONT_MONO,
} as const;

/** Rasterize small glyphs once at display density, independent of temporary pressure drops. */
export function textResolution() {
  if (typeof window === 'undefined' || getVisualQualityProfile().tier === 'low') return 1;
  return Math.min(3, Math.ceil(window.devicePixelRatio || 1));
}

/** Uppercase label / body copy in the UI sans face, tracked out so it reads as instrumentation. */
export function neonLabelStyle(
  fontSize: number,
  color: string = NEON_TEXT.secondary,
  letterSpacing = Math.max(0.5, fontSize * 0.09)
): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    resolution: textResolution(),
    fontSize: `${fontSize}px`,
    color,
    fontFamily: NEON_FONT.label,
    fontStyle: 'bold',
    letterSpacing,
  };
}

/** Tabular numeric readout. */
export function neonReadoutStyle(
  fontSize: number,
  color: string = NEON_TEXT.primary
): Phaser.Types.GameObjects.Text.TextStyle {
  return { resolution: textResolution(), fontSize: `${fontSize}px`, color, fontFamily: NEON_FONT.mono };
}
