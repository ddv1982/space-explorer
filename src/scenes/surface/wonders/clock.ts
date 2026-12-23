import { read, VECTORS } from '@/config/wonders/brassStrider';
import { livingClockwork } from './livingClockwork';
import { clockSong } from './clockSong';
import type { Wonder } from './wonder';

/** Gearhaven: the maker of the city still walks its rounds. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 37, greeting: 15, met: read },
  vectors: VECTORS,
  view: livingClockwork,
  song: clockSong,
};
