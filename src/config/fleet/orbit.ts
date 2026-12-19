import type { FlightPath, SkyObject } from '../flightPaths';

// Diameters and maximum limb inset are fractions of the short edge.
// Each track moves from a distant first view to its own framing in orbit.
const tracks = {
  horizon: { sizes: [1.18, 2.28], inset: 0.69, entry: 0.65, y: 0.6, travel: 0.09 },
  rings: { sizes: [0.79, 1.36], inset: 0.64, entry: 0.78, y: -0.03, travel: 0.36 },
  moons: { sizes: [0.55, 1.1], inset: 0.66, entry: 0.79, y: 0.21, travel: 0.19 },
  orbit: { sizes: [0.83, 1.32], inset: 0.7, entry: 0.8, y: 0.28, travel: 0.28 },
  eclipse: { sizes: [0.91, 1.32], inset: 0.71, entry: 0.76, y: 0.33, travel: 0.27 },
  deep: { sizes: [0.4, 1.03], inset: 0.53, entry: 0.84, y: 0.21, travel: 0.19 },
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
