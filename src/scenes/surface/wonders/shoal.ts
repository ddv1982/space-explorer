import { overhead } from '@/config/wonders/lightSwallow';
import { livingAurora } from './livingAurora';
import { swallowSong } from './swallowSong';
import type { Wonder } from './wonder';

/** Lumen Gate: the aurora is a swallow of light. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 34, greeting: 15, met: overhead },
  view: livingAurora,
  song: swallowSong,
};
