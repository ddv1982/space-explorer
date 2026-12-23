import { looks } from '@/config/wonders/islandTurtle';
import { islandSong } from './islandSong';
import { livingIsland } from './livingIsland';
import type { Wonder } from './wonder';

/** Omega Spire: islands hang in the sky, and the slowest of them has a heart. */
export const wonder: Wonder = {
  // Eleven single uniforms, and more precision than the oldest chips have.
  vectors: 11,
  tempo: { ripple: 11, gaze: 32, descent: 42, greeting: 20, met: looks + 4 },
  view: livingIsland,
  song: islandSong,
};
