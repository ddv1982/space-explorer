import type { Surface } from './surfaces';

interface Verge {
  /** The air between the lens and the near shoulder. */
  tint: number;
  /** Colour thrown by the lamps, buds or crystals as you pass. */
  glow: number;
  /** How far the wind bends each standing kind: iron barely moves, reeds bow. */
  sway: [number, number, number];
}

/** What stands beside each road and lies buried in its bank. */
export const verges: Partial<Record<Surface['event'], Verge>> = {
  shoal: { tint: 0xd8fff0, glow: 0x7dffd0, sway: [0.004, 0.03, 0.1] },
  leviathan: { tint: 0xc8ecff, glow: 0xffb45e, sway: [0, 0.05, 0.03] },
  embers: { tint: 0xffc4a6, glow: 0xff7a2e, sway: [0, 0, 0.07] },
  clock: { tint: 0xf6d6b0, glow: 0xffb44e, sway: [0.006, 0, 0.09] },
  nursery: { tint: 0xe6d2ff, glow: 0x74f4ff, sway: [0, 0.03, 0.08] },
  beacon: { tint: 0xf2c49c, glow: 0xffb25e, sway: [0.13, 0.012, 0] },
  choir: { tint: 0xe0c8ff, glow: 0xe48cff, sway: [0, 0.004, 0.07] },
  windows: { tint: 0xcfc4ff, glow: 0xffb45e, sway: [0.004, 0, 0.08] },
  sails: { tint: 0xffe0b0, glow: 0xffc04a, sway: [0.03, 0, 0.07] },
  gravity: { tint: 0xd9ccff, glow: 0xa6c0ff, sway: [0.012, 0.008, 0.08] },
  garden: { tint: 0xffe6bc, glow: 0x9cf2e2, sway: [0.03, 0, 0.08] },
  suns: { tint: 0xffd9ec, glow: 0xffb48a, sway: [0, 0.05, 0.03] },
  migration: { tint: 0xd6fff0, glow: 0x7dffdc, sway: [0.03, 0, 0.09] },
  dawn: { tint: 0xffdcae, glow: 0xffc45a, sway: [0, 0.004, 0.06] },
};
