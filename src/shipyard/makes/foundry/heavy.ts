import { bandY, cylZ, frustumZ, ringZ } from '../../bossKit';
import { aerofoil, cockpit, fin, nozzle, pair, type Chord } from '../../craft';
import { box, ellipsoid, podY } from '../../kit';
import { strip } from '../../lightCraftParts';
import { loft, shells, type Ring } from '../../loft';
import { banded, foundry, furnace, launch, pipe, twin } from './kit';

/** Gunship: two siege guns with engines, joined by a bridge. */
export function buildGunship() {
  const m = foundry('#1c4fae', '#4aa2ff', '#eef8ff');
  const hull: Ring[] = [
    [11.4, -14, 1.8, 2.3, 1.8],
    [12.2, -8, 2.2, 4.2, 3],
    [12.2, 0, 2.2, 4, 3],
    [11.6, 8, 2, 2.9, 2.4],
  ];
  const deck: Ring[] = [
    [0, -9.6, 1.6, 2.4, 1.4],
    [0, -5, 2, 4.4, 2.2],
    [0, 1, 2, 3.6, 2],
    [0, 8, 1.4, 1, 0.8],
  ];
  return launch(
    box(0, -3.4, 1.4, 18, 5.6, 1.8, m.steel),
    [-5.4, -1.4].map((y) => box(0, y, 2.5, 18, 0.7, 0.7, m.dark)),
    loft(deck, m.shell),
    cockpit(m, 3.4, 3.6, 1.2, 3, 1.1),
    furnace(m, 0, -4.4, 4, 2.3),
    nozzle(m, 0, -11.4, 1.6, 1.4, 3),
    pair(hull, m.coat, { power: 3 }),
    twin((side) => [
      ...shells(
        hull.map(([x, ...rest]) => [side * x, ...rest] as const),
        [0.12, 0.42, 0.7, 0.92],
        [m.accent, m.accent, m.shell],
        {
          lift: 0.35,
          power: 3,
        }
      ),
      // The gun runs through the hull and out of the nose.
      banded(m, side * 11.7, 11.8, 2, 1.7, 9, 4),
      podY(side * 11.7, 16.6, 2, 2.1, 1.7, m.dark),
      ellipsoid(side * 11.7, 17.2, 2.2, 1.3, 0.8, 1.2, m.lamp),
      ellipsoid(side * 11.7, 17.4, 2.8, 0.6, 0.5, 0.7, m.hot),
      // Shell drum on the outer flank.
      banded(m, side * 16, -4, 2, 1.7, 6.6, 4, m.accent),
      ...[-7.6, -6, -4.4].map((y) => box(side * 12, y, 5.4, 3.4, 0.7, 0.3, m.lamp)),
      nozzle(m, side * 11.4, -15.6, 1.8, 2, 4),
      pipe(
        [
          [side * 2, -4.4, 4],
          [side * 5.4, -6.6, 4],
          [side * 9, -5.8, 4.6],
        ],
        0.6,
        m.steel
      ),
    ])
  );
}

/** Sower: a mine rack wrapped around a hub. The front of the ring is the chute. */
export function buildSower() {
  const m = foundry('#5b2bb0', '#b14cff', '#f4e4ff');
  const slots = Array.from({ length: 7 }, (_, i) => Math.PI / 2 + ((i + 1) / 8) * Math.PI * 2);
  return launch(
    cylZ(0, 0, 0.7, 13.6, 1.2, m.coat, 40),
    ringZ(0, 0, 1.6, 13.4, 1.1, m.accent, Math.PI * 1.72, Math.PI * 0.64),
    ringZ(0, 0, 1.4, 5.8, 0.7, m.steel),
    slots.flatMap((a) => {
      const x = Math.cos(a) * 9.6;
      const y = Math.sin(a) * 9.6;
      const spoke = a + Math.PI / 8;
      const wall = box(Math.cos(spoke) * 9.7, Math.sin(spoke) * 9.7, 2, 6.8, 0.8, 2.2, m.steel);
      wall.rotation.z = spoke;
      return [
        cylZ(x, y, 1.4, 3.1, 0.3, m.dark),
        ellipsoid(x, y, 2.7, 2.35, 2.35, 2.1, m.shell),
        ringZ(x, y, 2.9, 2.3, 0.3, m.dark),
        ellipsoid(x, y, 4.4, 0.95, 0.95, 0.6, m.lamp),
        wall,
      ];
    }),
    frustumZ(0, 0, 2.6, 4.2, 5.4, 3.2, m.accent),
    furnace(m, 0, 0, 4.6, 3, 3),
    // Launch chute with its doors open.
    box(0, 10.4, 1.5, 5, 7, 0.6, m.dark),
    box(0, 10.4, 1.9, 1.1, 6.6, 0.3, m.lamp),
    twin((side) => [
      box(side * 3, 10.8, 2.2, 1.1, 8, 2.4, m.accent),
      nozzle(m, side * 5, -14.4, 1.4, 1.7, 3.4),
      podY(side * 5, -11.6, 1.4, 2, 3.4, m.steel),
    ])
  );
}

/** Bomber: a wing full of open bays. Frames swing the doors apart. */
export function buildBomber(frame: number) {
  const m = foundry('#b8730a', '#ff9d1f');
  const wing: Chord[] = [
    [0, 13, -10, 1.8, 5],
    [8, 9, -11, 1.7, 4.4],
    [15, 1, -11.6, 1.4, 3],
    [20.4, -5.6, -13, 1, 1.2],
  ];
  const gap = 1.5 + frame * 1.25;
  return launch(
    twin((side) => [
      aerofoil(wing, m.accent, { side, steps: 30 }),
      aerofoil(wing, m.coat, { side, span: [0.02, 0.98], chord: [0.01, 0.16], lift: 0.2 }),
      aerofoil(wing, m.shell, { side, span: [0.36, 0.62], chord: [0.3, 0.86], lift: 0.2 }),
      aerofoil(wing, m.coat, { side, span: [0.76, 0.94], chord: [0.3, 0.8], lift: 0.18 }),
      furnace(m, side * 10, -2.4, 3.7, 2.1, 2),
      strip(side * 13.6, 0.4, side * 18.6, -5.8, 0.6, 3.2, m.lamp),
      // Bay doors, then the shells waiting behind them.
      box(side * (gap + 1.5), -2.6, 5, 2.8, 12, 0.6, m.steel),
      strip(side * (gap + 0.3), 3.2, side * (gap + 0.3), -8.4, 0.35, 5.45, m.edge),
      nozzle(m, side * 4, -12.8, 1.8, 1.5, 3.4),
      nozzle(m, side * 9.6, -13.4, 1.6, 1.3, 3),
      fin(
        m.accent,
        side,
        15.6,
        1.8,
        [
          [-5, 0],
          [-11, 3.6],
          [-15, 3.6],
          [-13, 0],
        ],
        0.4,
        0.5
      ),
    ]),
    box(0, -2.6, 4.5, gap * 2, 12, 0.4, m.dark),
    [1.8, -2.6, -7].flatMap((y) => [
      ellipsoid(0, y, 4.8, Math.min(1.9, gap * 0.8), 1.9, 0.9, m.lamp),
      ellipsoid(0, y, 5.4, Math.min(0.9, gap * 0.4), 0.9, 0.5, m.hot),
    ]),
    loft(
      [
        [0, 3.6, 3.6, 2.6, 1.4],
        [0, 9, 3, 2.5, 1.6],
        [0, 14.6, 1.8, 0.7, 0.7],
      ],
      m.shell
    ),
    cockpit(m, 9, 4.2, 1.25, 3, 1)
  );
}

/** Picket turret: a mortar drum bolted to a hexagonal footing. */
export function buildTurret() {
  const m = foundry('#a9700e', '#ffab22');
  return launch(
    cylZ(0, 0, 0.8, 9.6, 1.6, m.coat, 6),
    cylZ(0, 0, 1.8, 8.2, 0.7, m.accent, 6),
    Array.from({ length: 6 }, (_, i) => {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      return cylZ(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 2.5, 0.9, 0.9, m.edge, 6);
    }),
    ringZ(0, 0, 2.4, 5.8, 0.4, m.lamp),
    frustumZ(0, 0, 3.6, 4.4, 5.3, 2.6, m.shell),
    furnace(m, 0, -1, 5.2, 2.3, 2),
    box(0, 4.6, 4, 5.4, 3, 2.6, m.accent),
    banded(m, 0, 7, 4, 1.6, 6, 3),
    podY(0, 9.4, 4, 2, 1.2, m.dark),
    bandY(0, 9.9, 4, 1.5, 0.3, m.lamp),
    ellipsoid(0, 9.7, 4.6, 1, 0.5, 0.9, m.hot),
    twin((side) => banded(m, side * 4.4, 0.6, 3.6, 0.9, 5, 3))
  );
}
