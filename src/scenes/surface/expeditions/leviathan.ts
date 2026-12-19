import type { Rover } from '@/systems/exploration/rover';
import { ease } from '@/systems/flight/passage';

// The two clear stretches lie on opposite sides of the family's channel.
// Use the second if the breach occupied the first, never replay on reversal.
export function iceLife(rover: Rover) {
  let previous = 0,
    passage = 0,
    centre = rover.x,
    gathering = 0,
    quiet = 1;
  return (time: number, ice: number[], occupied: boolean) => {
    const dt = Math.max(0, Math.min(0.1, time - previous));
    previous = time;
    const { x, direction, speed } = rover;
    const bank = x < 12000 ? x - 8450 : x - 15500;
    const radius = x < 12000 ? 960 : 1360;
    const margin = radius - Math.abs(bank);
    const clear = ease(margin / 285);
    // Let the last fry dive before the family enters, even on a fast crossing.
    quiet += ((occupied ? 0 : 1) - quiet) * (1 - Math.exp(-dt * (occupied ? 10 : 2)));
    // At least the shoulder and trailing fin must make it past the pilot
    // before reaching opaque ice, even if a breach has delayed the start.
    const room = radius - Math.sign(speed) * bank;
    if (!passage && !occupied && margin > 240 && room > Math.abs(speed) * 3.3) {
      passage = dt;
    } else if (passage) passage = Math.min(5, passage + dt);

    // Keep a world position: the school lags a turn and is left in the wake
    // when the pilot pulls away. Fish split to either side as the group dives.
    const calm = !occupied && !rover.boosting && Math.abs(speed) < 12;
    const target = x + direction * 73;
    centre += (target - centre) * (1 - Math.exp(-dt * (calm ? 2 : 0.95)));
    gathering += (Number(calm) - gathering) * (1 - Math.exp(-dt * (calm ? 1.2 : 3.8)));
    ice[0] = passage * 0.2;
    ice[1] = clear * (time ? quiet : Number(!occupied));
    ice[2] = time ? gathering : Number(calm);
    ice[3] = time ? centre : target;
  };
}
