import { looks } from '@/config/wonders/dawnOwl';
import { livingDawn } from './livingDawn';
import type { Wonder } from './wonder';
import { owlSong } from './owlSong';

/** Solenne: somebody has kept two lamps burning in the hills, all this time. */
export const wonder: Wonder = {
  // More precision than the oldest chips have.
  vectors: 16,
  tempo: { ripple: 11, gaze: 32, descent: 42, greeting: 19, met: looks + 6 },
  view: livingDawn,
  song: owlSong,
};
