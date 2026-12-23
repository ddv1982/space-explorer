import { held } from '@/config/wonders/lanternMedusa';
import { livingLantern } from './livingLantern';
import { lanternSong } from './lanternSong';
import type { Wonder } from './wonder';

/** Korra Vale: the lanterns in the coral are her children. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 38, greeting: 16, met: held },
  // Nine single uniforms, and more precision than the oldest chips have.
  vectors: 9,
  view: livingLantern,
  song: lanternSong,
};
