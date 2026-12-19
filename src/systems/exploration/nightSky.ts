import { constellations } from '@/config/nightLetters';
import { letters, type Atlas } from '@/config/atlas';
import { phase } from './fieldTrip';
import { beyondFalls } from './forces';
import type { Journey } from './journey';

export function letterPair(level: number) {
  const [name, first, last] = constellations.find(([, a, b]) => a[0] === level || b[0] === level)!;
  return { name, first, last, local: first[0] === level ? first : last, other: first[0] === level ? last : first };
}

// Only the drive clock advances a reading. The sky can still be photographed
// or redrawn during a pause, even with ambient animation switched off.
export function nightSky(level: number, atlas: Atlas, journey: Journey) {
  const { rover } = journey;
  const event = rover.world.event;
  let rest = 0;
  return {
    open(hour: number) {
      return (
        phase(hour) === 3 &&
        !(event === 'shoal' && beyondFalls(rover.x) > 0) &&
        !(event === 'gravity' && journey.inside > 0)
      );
    },
    get rest() {
      return rest;
    },
    step(dt: number, hour: number, stopped: boolean) {
      rest = stopped && this.open(hour) ? Math.min(6, rest + dt) : 0;
      if (rest < 6 || atlas.letters[level - 1]) return false;
      letters.add(level, 1);
      atlas.letters = letters.read();
      return true;
    },
  };
}
