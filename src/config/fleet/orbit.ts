import type { FlightPath, SkyObject } from '../flightPaths';

// Diameters and maximum limb inset are fractions of the short edge.
// Each track blends its opening composition into the close approach. Both
// use the same inset, so the destination stays on its side of the lane.
const tracks = {
  horizon: {
    opening: { sizes: [1.18, 2.28], entry: 0.65, y: 0.6, travel: 0.09 },
    sizes: [0.68, 2.48],
    inset: 0.69,
    entry: 0.47,
    y: 0.47,
    travel: 0.25,
  },
  rings: {
    opening: { sizes: [0.79, 1.36], entry: 0.78, y: -0.03, travel: 0.36 },
    sizes: [0.42, 1.92],
    inset: 0.64,
    entry: 0.72,
    y: 0.17,
    travel: 0.31,
  },
  moons: {
    opening: { sizes: [0.55, 1.1], entry: 0.79, y: 0.21, travel: 0.19 },
    sizes: [0.32, 1.72],
    inset: 0.66,
    entry: 0.66,
    y: 0.3,
    travel: 0.26,
  },
  orbit: {
    opening: { sizes: [0.83, 1.32], entry: 0.8, y: 0.28, travel: 0.28 },
    sizes: [0.46, 1.96],
    inset: 0.7,
    entry: 0.76,
    y: 0.37,
    travel: 0.28,
  },
  eclipse: {
    opening: { sizes: [0.91, 1.32], entry: 0.76, y: 0.33, travel: 0.27 },
    sizes: [0.51, 2.06],
    inset: 0.71,
    entry: 0.76,
    y: 0.36,
    travel: 0.34,
  },
  deep: {
    opening: { sizes: [0.4, 1.03], entry: 0.84, y: 0.21, travel: 0.19 },
    sizes: [0.24, 1.66],
    inset: 0.53,
    entry: 0.75,
    y: 0.32,
    travel: 0.19,
  },
} as const;

const craft = {
  ark: ['transit', '0'],
  hauler: ['transit', '1'],
  ferry: ['transit', '2'],
  ice: ['transit', '3'],
  ore: ['transit', '4'],
  scaffold: ['frontier', '0'],
  foundry: ['frontier', '2'],
  dock: ['orbital', '1'],
  dish: ['orbital', '2'],
} as const satisfies Record<SkyObject, readonly [string, string]>;

const traffic = {
  ark: [0, 1, 0.33],
  convoy: [1, 4, 0.17],
  terminal: [2, 1, 0.48],
  glacier: [3, 6, 0.37],
  crust: [4, 5, 0.42],
} as const;

const structures: Partial<Record<FlightPath['landmark'], [string, string]>> = {
  yard: ['frontier', '0'],
  station: ['orbital', '0'],
  telescope: ['orbital', '2'],
};

export const orbit = { tracks, craft, traffic, structures };
