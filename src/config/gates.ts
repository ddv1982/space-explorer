import type { Surface } from './surfaces';

/** The one large thing you drive through on a world. Sizes are game units. */
export interface Gate {
  /** Where it crosses the road. Keep it on level ground, clear of pads, sites and the wonder. */
  x: number;
  /** What falls inside it: position from the centre, height above the road, width, colours and speed. */
  pour?: {
    x: number;
    y: number;
    width: number;
    cool: number;
    hot: number;
    speed: number;
    /** Sand and water take the daylight. Metal makes its own. */
    lit?: boolean;
  };
  /** Machinery that moves by itself: frame, centre above the road, size, then a turn or a swing. `lit` parts glow at night. */
  parts?: {
    frame: number;
    x: number;
    y: number;
    size: number;
    near?: boolean;
    lit?: boolean;
    turn?: number;
    swing?: number;
  }[];
  /** Front legs that stand elsewhere than usual: position from the centre and width. */
  feet?: readonly (readonly [x: number, wide: number])[];
  /** Lift the far layer until its footings clear the shoulder of the road. */
  rise: number;
  /** The painting's own air between the lens and the iron. */
  tint: number;
  /** Light it throws on the road and on whatever passes beneath. */
  glow: number;
}

export const GATE = { width: 960, height: 880, below: 300 };

// Only worlds whose gate holds up next to their painting have one.
export const gates: Partial<Record<Surface['event'], Gate>> = {
  shoal: {
    x: 16600,
    rise: 58,
    tint: 0xd2fff0,
    glow: 0x7dffd0,
    parts: [{ frame: 0, x: 40, y: 330, size: 250, swing: 0.16 }],
  },
  embers: {
    x: 16520,
    rise: 62,
    tint: 0xffcdb4,
    glow: 0xff8a34,
    pour: { x: -31, y: 263, width: 26, cool: 0xff3d08, hot: 0xffe08a, speed: 1.6 },
  },
  clock: {
    x: 16680,
    rise: 56,
    tint: 0xffe2b8,
    glow: 0xffb44e,
    parts: [
      { frame: 0, x: 0, y: 372, size: 640, turn: 0.16 },
      { frame: 1, x: -214, y: 214, size: 300, turn: -0.32 },
      { frame: 2, x: 0, y: 330, size: 520, near: true, swing: 0.34 },
    ],
  },
  beacon: {
    feet: [
      [-436, 40],
      [-377, 26],
      [429, 40],
    ],
    x: 13860,
    rise: 58,
    tint: 0xffd6ae,
    glow: 0xffb25e,
    pour: { x: 96, y: 400, width: 46, cool: 0x8a4a22, hot: 0xffcf92, speed: 1.3, lit: true },
  },
  choir: {
    feet: [
      [-392, 120],
      [-300, 44],
      [300, 44],
      [390, 106],
    ],
    x: 13800,
    rise: 58,
    tint: 0xe2ccff,
    glow: 0xe08cff,
    parts: [{ frame: 0, x: 0, y: 172, size: 300, lit: true, swing: 0.13 }],
  },
  windows: {
    x: 2400,
    rise: 60,
    tint: 0xd6c8ff,
    glow: 0xffb45e,
    parts: [
      { frame: 0, x: 0, y: 314, size: 152, lit: true, turn: 0.05 },
      { frame: 1, x: 0, y: 236, size: 190, near: true, lit: true, swing: 0.09 },
    ],
  },
  sails: {
    x: 16500,
    rise: 56,
    tint: 0xffe6bd,
    glow: 0xffc04a,
    parts: [
      { frame: 0, x: -206, y: 262, size: 190, turn: 0.42 },
      { frame: 0, x: 206, y: 262, size: 190, turn: -0.42 },
      { frame: 1, x: 0, y: 330, size: 300, near: true, swing: 0.42 },
    ],
  },
  migration: {
    feet: [
      [-428, 32],
      [-364, 34],
      [364, 34],
      [428, 32],
    ],
    x: 4600,
    rise: 58,
    tint: 0xc4ffee,
    glow: 0x7dffdc,
    parts: [{ frame: 0, x: 0, y: 292, size: 330, lit: true, swing: 0.08 }],
  },
  dawn: {
    feet: [
      [-399, 48],
      [399, 48],
    ],
    x: 7840,
    rise: 56,
    tint: 0xffe6b8,
    glow: 0xffcf6e,
    parts: [{ frame: 0, x: 0, y: 310, size: 400, lit: true, turn: 0.1 }],
  },
};
