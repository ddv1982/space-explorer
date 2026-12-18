import type { FlightPath, SkyObject } from '../flightPaths';

// Perspective from three depths: entering orbit, passing closest, then settling into the boss arena.
// Sizes are diameters in units of the short edge. Inset measures how much of the world clears the edge.
const tracks = {
  horizon: { sizes: [1.34, 2.38, 1.98], inset: 0.69, y: 0.75, travel: 0.44 },
  rings: { sizes: [0.79, 1.28, 1.06], inset: 0.62, y: -0.03, travel: 0.21 },
  moons: { sizes: [0.55, 0.68, 0.84], inset: 0.59, y: 0.21, travel: 0.19 },
  orbit: { sizes: [0.83, 1.12, 1.27], inset: 0.7, y: 0.28, travel: 0.28 },
  eclipse: { sizes: [0.91, 1.2, 1.04], inset: 0.71, y: 0.33, travel: 0.32 },
  deep: { sizes: [0.4, 0.54, 0.74], inset: 0.53, y: 0.21, travel: 0.19 },
} as const;

const craft = {
  ark: ['transit', '0'],
  hauler: ['transit', '1'],
  ferry: ['transit', '2'],
  ice: ['transit', '3'],
  ore: ['transit', '4'],
  scaffold: ['frontier', '0'],
  hulk: ['frontier', '1'],
  foundry: ['frontier', '2'],
  dock: ['orbital', '1'],
  dish: ['orbital', '2'],
} as const satisfies Record<SkyObject, readonly [string, string]>;

const traffic = {
  ark: [0, 1, 0.68],
  convoy: [1, 4, 0.22],
  terminal: [2, 1, 0.48],
  glacier: [3, 6, 0.37],
  crust: [4, 5, 0.42],
  wreckage: [1, 3, 0.58],
} as const;

const structures: Partial<Record<FlightPath['landmark'], [string, string]>> = {
  yard: ['frontier', '0'],
  wreck: ['frontier', '1'],
  refinery: ['frontier', '2'],
  station: ['orbital', '0'],
  telescope: ['orbital', '2'],
};

export const orbit = { tracks, craft, traffic, structures };
