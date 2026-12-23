import { looks } from '@/config/wonders/cloudRay';
import { cradleSong } from './cradleSong';
import { livingCradle } from './livingCradle';
import type { Wonder } from './wonder';

/** Nacre: somebody sings in the clouds, too low to hear. */
export const wonder: Wonder = {
  // More precision than the oldest chips have.
  vectors: 16,
  tempo: { ripple: 11, gaze: 32, descent: 43, greeting: 19, met: looks + 4 },
  view: livingCradle,
  song: cradleSong,
};
