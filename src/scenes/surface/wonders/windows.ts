import { looks } from '@/config/wonders/nightMoth';
import { livingWindows } from './livingWindows';
import type { Wonder } from './wonder';
import { windowSong } from './windowSong';

/** Umbral Rook: when a window goes dark here, somebody may be sitting on it. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 38, greeting: 16, met: looks + 4 },
  view: livingWindows,
  song: windowSong,
};
