import type { Surface } from './surfaces';

interface Verge {
  /** Full daylight on this road. */
  tint: number;
  /** Colour thrown by the lamps, buds or crystals as you pass. */
  glow: number;
  /** Frames that grow in loose clumps out of the soil. */
  grows: number[];
  /** One made thing that stands alone at the far shoulder. */
  stands?: number;
  /** How far the wind bends each frame: iron barely moves, reeds bow. */
  sway: [number, number, number];
}

/** What grows and stands beside each road. The water worlds and the falling sky keep a clear surface. */
export const verges: Partial<Record<Surface['event'], Verge>> = {
  shoal: { tint: 0xd8fff0, glow: 0x7dffd0, grows: [2], sway: [0, 0, 0.1] },
  embers: { tint: 0xffc4a6, glow: 0xff7a2e, grows: [0, 2], stands: 1, sway: [0, 0, 0.07] },
  clock: { tint: 0xf6d6b0, glow: 0xffb44e, grows: [2], stands: 0, sway: [0.006, 0, 0.09] },
  beacon: { tint: 0xf2c49c, glow: 0xffb25e, grows: [0], stands: 1, sway: [0.13, 0.012, 0] },
  choir: { tint: 0xe0c8ff, glow: 0xe48cff, grows: [0, 2], sway: [0, 0, 0.07] },
  windows: { tint: 0xcfc4ff, glow: 0xffb45e, grows: [2], stands: 0, sway: [0.004, 0, 0.08] },
  sails: { tint: 0xffe0b0, glow: 0xffc04a, grows: [2], stands: 0, sway: [0.03, 0, 0.07] },
  garden: { tint: 0xffe6bc, glow: 0x9cf2e2, grows: [2], sway: [0, 0, 0.08] },
  migration: { tint: 0xd6fff0, glow: 0x7dffdc, grows: [2], sway: [0, 0, 0.09] },
  dawn: { tint: 0xffdcae, glow: 0xffc45a, grows: [2], stands: 0, sway: [0, 0, 0.06] },
};
