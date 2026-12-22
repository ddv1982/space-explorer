import type { Surface } from './surfaces';

/** The one large thing you drive through on a world. Sizes are game units. */
interface Gate {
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
  /** Machinery that moves by itself: frame, centre above the road, size, then a turn or a swing. */
  parts?: { frame: number; x: number; y: number; size: number; near?: boolean; turn?: number; swing?: number }[];
  /** Standing in water, it leaves its picture on the surface. */
  afloat?: boolean;
  /** Lift the far layer until its footings clear the shoulder of the road. */
  rise: number;
  /** The painting's own air between the lens and the iron. */
  tint: number;
  /** Light it throws on the road and on whatever passes beneath. */
  glow: number;
}

export const GATE = { width: 960, height: 880, below: 300 };

export const gates: Partial<Record<Surface['event'], Gate>> = {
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
  nursery: {
    x: 14128,
    rise: 0,
    tint: 0xf0dcff,
    glow: 0x6cf2ff,
    afloat: true,
    pour: { x: 118, y: 330, width: 74, cool: 0x2b9fc4, hot: 0xd8fbff, speed: 1.15, lit: true },
  },
  beacon: {
    x: 13860,
    rise: 58,
    tint: 0xffd6ae,
    glow: 0xffb25e,
    pour: { x: 96, y: 400, width: 46, cool: 0x8a4a22, hot: 0xffcf92, speed: 1.3, lit: true },
  },
};
