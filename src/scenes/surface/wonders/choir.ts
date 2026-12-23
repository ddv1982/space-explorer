import { bows } from '@/config/wonders/crystalStag';
import { choirSong } from './choirSong';
import { livingChoir } from './livingChoir';
import type { Wonder } from './wonder';

/** Vesper Nine: one of the voices in the stone was never a stone. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 40, greeting: 17, met: bows + 3 },
  // Sixteen single uniforms, and more precision than the oldest chips have.
  vectors: 16,
  view: livingChoir,
  song: choirSong,
};
