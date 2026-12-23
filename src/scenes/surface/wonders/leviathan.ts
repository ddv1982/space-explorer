import { seen } from '@/config/wonders/cityBelow';
import { livingCity } from './livingCity';
import { citySong } from './citySong';
import type { Wonder } from './wonder';

/** Mira Shoal: the drowned city under the water is asleep. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: seen },
  view: livingCity,
  song: citySong,
};
