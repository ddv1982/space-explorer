import { looks } from '@/config/wonders/sailDragon';
import { livingSails } from './livingSails';
import { sailSong } from './sailSong';
import type { Wonder } from './wonder';

/** Hive Lathe: a thousand sails hang over the works, and one of them is a wing. */
export const wonder: Wonder = {
  // Sixteen single uniforms, and more precision than the oldest chips have.
  vectors: 16,
  tempo: { ripple: 11, gaze: 29, descent: 39, greeting: 17, met: looks + 4 },
  view: livingSails,
  song: sailSong,
};
