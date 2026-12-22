import * as THREE from 'three';
import { aerofoil, cockpit, craftMaterials, fin, gun, intake, nozzle, pair, type Chord } from '../craft';
import { box } from '../kit';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** Pursuit racer. One enormous engine with a cockpit strapped to the front and knives for wings. */
export function buildFalcon() {
  const m = craftMaterials({
    shell: '#d3161c',
    coat: '#f1ece4',
    accent: '#ffb02e',
    glow: '#ff7a3c',
    hot: '#fff3dc',
    glass: '#ff9a3a',
    wear: 0.2,
    metalness: 0.18,
    calm: 1,
  });
  const ship = new THREE.Group();
  const body: Ring[] = [
    [0, -15, 1.8, 2.7, 2.5],
    [0, -10, 2, 3.3, 3],
    [0, -3, 2, 3, 2.8],
    [0, 3, 1.8, 2, 2.2],
    [0, 9, 1.4, 1.3, 1.6],
    [0, 15, 0.9, 0.75, 0.9],
    [0, 21, 0.5, 0.08, 0.1],
  ];
  ship.add(
    loft(body, m.shell, { power: 2.1, steps: 48, around: 36 }),
    ...shells(body, [0.02, 0.09, 0.2], [m.steel, m.coat], { lift: 0.2, power: 2.1 }),
    ...shells(body, [0.8, 0.98], [m.coat], { lift: 0.07, power: 2.1 }),
    cockpit(m, 3, 3.6, 1.15, 4.6, 1.3),
    // Racing stripe over the spine, broken by the canopy.
    strip(0, -2.6, 0, -9.6, 1.5, 4.98, m.coat, 0.34),
    strip(0, -3, 0, -9.4, 0.4, 5.3, m.lamp),
    nozzle(m, 0, -17.4, 1.8, 2.7, 4.4)
  );
  const duct: Ring[] = [
    [2.6, -13, 1.6, 1.1, 1.4],
    [3.8, -8, 1.9, 1.7, 1.9],
    [4.3, -2, 2, 1.6, 1.8],
    [4, 3.4, 1.9, 1.15, 1.4],
  ];
  ship.add(
    ...pair(duct, m.coat, { power: 2.8, steps: 24 }),
    ...pair(duct, m.shell, { power: 2.8, from: 0.45, to: 0.8, lift: 0.14, tuck: 0.8, steps: 10 })
  );
  const wing: Chord[] = [
    [3, -1.4, -11.4, 1, 1.5],
    [8, -7.6, -14.6, 0.7, 0.9],
    [12.6, -13.4, -18, 0.2, 0.5],
    [15.4, -17.6, -20, -0.2, 0.2],
  ];
  const canard: Chord[] = [
    [0.8, 13.4, 10.6, 1, 0.5],
    [5.6, 9.4, 8, 0.8, 0.2],
  ];
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    ship.add(
      aerofoil(wing, m.shell, { side, steps: 26 }),
      aerofoil(wing, m.coat, { side, span: [0.36, 0.62], chord: [0.04, 0.95], lift: 0.09 }),
      aerofoil(wing, m.accent, { side, span: [0.68, 0.76], chord: [0.04, 0.95], lift: 0.09 }),
      strip(x(5), -4.4, x(14.6), -16.8, 0.24, 1.35, m.lamp),
      aerofoil(canard, m.coat, { side, steps: 10 }),
      intake(m, x(4), 4.4, 1.9, 1.2, 1.4, 2.6),
      gun(m, x(6.4), -1.4, 0.7, 8.4, 0.36),
      fin(
        m.shell,
        side,
        2.4,
        3.6,
        [
          [-7.4, 0],
          [-14, 5.4],
          [-17.6, 5.8],
          [-14.4, 0],
        ],
        0.62
      ),
      fin(
        m.accent,
        side,
        2.4,
        3.6,
        [
          [-12.6, 4.2],
          [-14, 5.5],
          [-17.7, 5.9],
          [-16.6, 4.2],
        ],
        0.62,
        0.44
      )
    );
    // Heat louvres where the skin runs thin over the engine.
    for (let i = 0; i < 6; i++)
      ship.add(box(x(1.95), -8 - i * 0.92, 4.4 - i * 0.04, 1.3, 0.42, 0.3, i % 2 ? m.dim : m.dark));
  }
  return ship;
}
