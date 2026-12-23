import type { Surface } from './surfaces';

/** Size of one clump on its sheet, where its foot stands, and how many different clumps a world has. */
export const VERGE_CELL = 320;
export const VERGE_FEET = 0.95;
export const VERGE_VARIANTS = 4;

interface Verge {
  /** Full daylight on this road. */
  tint: number;
  /** Colour thrown by the buds or crystals as you pass. Reeds and plumes give no light. */
  glow?: number;
  /** How far the wind bends it: crystal stands still, reeds bow. */
  sway: number;
}

/** What grows beside each road. The water worlds and the falling sky keep a clear surface. */
export const verges: Partial<Record<Surface['event'], Verge>> = {
  shoal: { tint: 0xd8fff0, glow: 0x7dffd0, sway: 0.1 },
  embers: { tint: 0xffc4a6, glow: 0xff7a2e, sway: 0.07 },
  clock: { tint: 0xf6d6b0, sway: 0.09 },
  beacon: { tint: 0xf2c49c, sway: 0.13 },
  choir: { tint: 0xe0c8ff, glow: 0xe48cff, sway: 0 },
  windows: { tint: 0xcfc4ff, glow: 0x9a86ff, sway: 0.08 },
  sails: { tint: 0xffe0b0, glow: 0xffc04a, sway: 0.07 },
  garden: { tint: 0xffe6bc, glow: 0x9cf2e2, sway: 0.08 },
  migration: { tint: 0xd6fff0, glow: 0x7dffdc, sway: 0.09 },
  dawn: { tint: 0xffdcae, glow: 0xffc45a, sway: 0.06 },
};
