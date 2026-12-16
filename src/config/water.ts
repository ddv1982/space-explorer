import type { Surface } from './surfaces';

// Swell at each landing (including the skimmer foreground), then travel
// along the painted stream in map lengths per second. Dry views use zero.
type Motion = [coast: number, front: number, refuge: number, current: number];
export const waterMotion: Record<Surface['event'], Motion> = {
  shoal: [0.85, 0.78, 0.62, 0.115],
  leviathan: [0.4, 0.72, 0.24, 0.091],
  embers: [0, 0, 0.32, 0.049],
  clock: [0, 0, 0, 0.21],
  nursery: [0.58, 0.82, 0.46, 0.11],
  beacon: [0, 0, 0, 0],
  choir: [0, 0.3, 0, 0],
  windows: [0.54, 0.47, 0, 0.105],
  sails: [0, 0.42, 0, 0.21],
  gravity: [0, 0, 0, 0.21],
  garden: [0, 0, 0.68, 0.12],
  suns: [0.72, 0.8, 0.94, 0.111],
  migration: [0, 0, 0, 0.099],
  dawn: [0, 0, 0, 0.21],
};
