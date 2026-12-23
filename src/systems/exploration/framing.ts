import type { Rover } from './rover';
import { terrain } from './terrain';

/** The ground the picture is framed on: the road itself on a bridge or a moving wave, the wheels elsewhere. */
export function hillside(rover: Rover) {
  return rover.bridge || rover.wonder.wave[1] ? terrain(rover.world, rover.x) : rover.wheels[1];
}

// Retain a view below the causeway even at the bottom of the canyon.
const rise = (hill: number) => hill * 0.66 - 0.61 * Math.max(0, -hill - 62);

/** How far the picture rises with the road, in road units. The rest of a climb shows as movement in the frame. */
export function lens(rover: Rover, roof = 0) {
  const hill = hillside(rover);
  return rise(hill) + Math.max(0, rover.y - hill - 110) * 0.87 * (1 - roof);
}

/** How far the picture will have risen once the pilot gets to `x`. */
export const framed = (rover: Rover, x: number) => rise(terrain(rover.world, x));

/** Height of the road in the picture once the pilot gets there. */
export function framedRoad(rover: Rover, x: number) {
  return rover.surface(x) - framed(rover, x);
}
