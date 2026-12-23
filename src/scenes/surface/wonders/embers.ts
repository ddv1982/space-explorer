import { looked, VECTORS } from '@/config/wonders/riverSerpent';
import { livingRiver } from './livingRiver';
import { riverSong } from './riverSong';
import type { Wonder } from './wonder';

/** Cinderreach: the river of lava is asleep. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: looked },
  vectors: VECTORS,
  view: livingRiver,
  song: riverSong,
};
