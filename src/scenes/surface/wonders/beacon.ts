import { greets } from '@/config/wonders/sandShip';
import { livingBeacon } from './livingBeacon';
import { beaconSong } from './beaconSong';
import type { Wonder } from './wonder';

/** Bastion Fall: the wreck in the desert remembers how it flew. */
export const wonder: Wonder = {
  tempo: { ripple: 11, gaze: 28, descent: 40, greeting: 17, met: greets },
  // Eight single uniforms, and more precision than the oldest chips have.
  vectors: 8,
  view: livingBeacon,
  song: beaconSong,
};
