import type { ShipHullId } from './shipHulls';

/** One engine bell in logical px from the hull centre, with its width against Vanguard's. */
type Jet = readonly [x: number, y: number, size: number];

/** Listed for starboard; every bell off the centre line has a twin to port. */
const starboard: Record<ShipHullId, readonly Jet[]> = {
  vanguard: [[3.2, 19, 1]],
  kestrel: [[3.05, 19.2, 0.95]],
  bastion: [
    [5.2, 18.8, 1.3],
    [10.4, 17.2, 0.7],
  ],
  falcon: [[0, 19.2, 1.75]],
  spectre: [[4.9, 13.8, 1.35]],
  tempest: [
    [8.8, 18, 0.95],
    [1.6, 18.8, 0.65],
  ],
  leviathan: [
    [3, 19, 1],
    [8.4, 15.4, 0.95],
  ],
  eclipse: [[2.6, 18.4, 0.8]],
  oriole: [[2.9, 18.4, 0.85]],
};

export function engineJets(hull: ShipHullId): readonly Jet[] {
  return starboard[hull].flatMap(([x, y, size]) =>
    x
      ? ([
          [-x, y, size],
          [x, y, size],
        ] as const)
      : ([[x, y, size]] as const)
  );
}
