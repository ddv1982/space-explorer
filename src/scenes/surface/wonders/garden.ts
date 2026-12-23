import { looks } from '@/config/wonders/leafBird';
import { gardenSong } from './gardenSong';
import { livingGarden } from './livingGarden';
import type { Wonder } from './wonder';

/** Aurelia: nobody counts the trees, so nobody misses the one that flies away. */
export const wonder: Wonder = {
  // Sixteen single uniforms, and more precision than the oldest chips have.
  vectors: 16,
  tempo: { ripple: 11, gaze: 31, descent: 39, greeting: 17, met: looks + 4 },
  view: livingGarden,
  song: gardenSong,
};
