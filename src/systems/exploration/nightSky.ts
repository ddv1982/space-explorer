import { constellations } from '@/config/nightLetters';
import { letters, type Atlas } from '@/config/atlas';
import { phase } from './fieldTrip';
import { beyondFalls } from './forces';
import type { Journey } from './journey';

export function letterPair(level: number) {
  const [name, first, last] = constellations.find(([, a, b]) => a[0] === level || b[0] === level)!;
  return { name, first, last, local: first[0] === level ? first : last, other: first[0] === level ? last : first };
}

// Progress depends only on active driving time, including in Still mode.
export function nightSky(level: number, atlas: Atlas, journey: Journey) {
  const { rover } = journey;
  const event = rover.world.event;
  let rest = 0;
  return (dt: number, hour: number, stopped: boolean) => {
    if (atlas.letters[level - 1]) return false;
    const open =
      stopped &&
      phase(hour) === 3 &&
      !(event === 'shoal' && beyondFalls(rover.x) > 0) &&
      !(event === 'gravity' && journey.inside > 0);
    rest = open ? rest + dt : 0;
    if (rest < 6) return false;
    letters.add(level, 1);
    atlas.letters = letters.read();
    return true;
  };
}
