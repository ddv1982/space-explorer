import { looks } from '@/config/wonders/mirrorNautilus';
import { livingMirror } from './livingMirror';
import { mirrorSong } from './mirrorSong';
import type { Wonder } from './wonder';

/** Ilyra: the sea remembers who floats on it, also when nobody does. */
export const wonder: Wonder = {
  // More precision than the oldest chips have.
  vectors: 16,
  tempo: { ripple: 11, gaze: 30, descent: 41, greeting: 19, met: looks + 4 },
  view: livingMirror,
  song: mirrorSong,
};
