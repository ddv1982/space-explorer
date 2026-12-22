import type { Surface } from './surfaces';

/** The one large thing you drive through on a world. Sizes are game units. */
interface Gate {
  /** Where it crosses the road. Keep it on level ground, clear of pads, sites and the wonder. */
  x: number;
  /** What falls inside it: position from the centre, height above the road, width, colours and speed. */
  pour?: { x: number; y: number; width: number; cool: number; hot: number; speed: number };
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
};
