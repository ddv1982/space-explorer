import * as THREE from 'three';
import { aerofoil, cockpit, craftMaterials, nozzle, pair, type Chord } from '../craft';
import { box, ellipsoid } from '../kit';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** Fleet cruiser. A broad whale-backed hull with ribs under the skin and an escort bay in each flank. */
export function buildLeviathan() {
  const m = craftMaterials({
    shell: '#c6d5cd',
    coat: '#17614d',
    accent: '#d9f05a',
    glow: '#5dffa0',
    hot: '#eefff2',
    glass: '#58f0a0',
    wear: 0.45,
    calm: 0.8,
  });
  const ship = new THREE.Group();
  const back: Ring[] = [
    [0, -16.4, 1, 3.2, 1.2],
    [0, -11, 1.6, 6, 2.8],
    [0, -3, 2, 8, 3.8],
    [0, 5, 2, 7.8, 3.8],
    [0, 11.6, 1.6, 6, 3],
    [0, 16.6, 1, 3.4, 1.7],
    [0, 19, 0.7, 0.9, 0.5],
  ];
  ship.add(
    loft(back, m.shell, { power: 2.2, steps: 48, around: 44 }),
    // Ribs: narrow courses standing proud of the skin, with light in the gaps.
    ...[0.12, 0.21, 0.3, 0.39, 0.48].map((from) =>
      loft(back, m.coat, { from, to: from + 0.05, lift: 0.34, tuck: 0.8, power: 2.2, steps: 8, around: 44 })
    ),
    ...[0.18, 0.27, 0.36, 0.45].map((from) =>
      loft(back, m.dim, { from, to: from + 0.012, lift: 0.1, tuck: 0.8, power: 2.2, steps: 3, around: 44 })
    ),
    ...shells(back, [0.8, 0.98], [m.coat], { lift: 0.2, power: 2.2 }),
    ...shells(back, [0.76, 0.785], [m.accent], { lift: 0.16, power: 2.2 }),
    // Dorsal keel and a small bridge: the pilot is a detail on a ship this size.
    loft(
      [
        [0, -14, 3.4, 0.4, 0.5],
        [0, -8, 5.2, 1.5, 1.1],
        [0, 1, 6, 1.9, 1.2],
        [0, 6, 5.7, 0.9, 0.7],
      ],
      m.coat,
      { power: 3 }
    ),
    cockpit(m, 7, 5.2, 1.5, 3.4, 1.4),
    strip(0, -0.8, 0, -9.6, 0.5, 7.3, m.lamp)
  );
  const fluke: Chord[] = [
    [5.8, 3.4, -8, 0.8, 1.8],
    [11, 0.6, -9.8, 0.4, 1.4],
    [15, -5, -13, -0.2, 0.8],
    [17, -10.6, -14.4, -0.6, 0.3],
  ];
  const bay: Ring[] = [
    [8.4, -10.4, 1.2, 1.3, 1.2],
    [9.6, -5, 1.4, 2.4, 2],
    [10, 2, 1.5, 2.5, 2.1],
    [9.2, 8, 1.4, 1.9, 1.7],
    [7.6, 12.2, 1.2, 0.5, 0.6],
  ];
  ship.add(
    ...pair(bay, m.shell, { power: 2.8, steps: 30 }),
    ...pair(bay, m.coat, { power: 2.8, from: 0.68, to: 0.94, lift: 0.18, tuck: 0.8, steps: 10 })
  );
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    ship.add(
      aerofoil(fluke, m.coat, { side, steps: 24 }),
      aerofoil(fluke, m.shell, { side, span: [0.4, 0.97], chord: [0.03, 0.34], lift: 0.12 }),
      aerofoil(fluke, m.accent, { side, span: [0.72, 0.8], chord: [0.4, 0.92], lift: 0.12 }),
      strip(x(12.2), -5, x(16), -11.4, 0.28, 1.3, m.lamp),
      // Escort bay: a lit deck with a craft waiting on the rails.
      box(x(10), -1, 3.5, 2.9, 9.4, 0.5, m.dark),
      strip(x(8.7), 3.4, x(8.7), -5.4, 0.22, 3.72, m.lamp),
      strip(x(11.3), 3.4, x(11.3), -5.4, 0.22, 3.72, m.lamp),
      nozzle(m, x(3), -17.8, 1.2, 1.55, 3.6),
      nozzle(m, x(8.4), -13.8, 1.2, 1.5, 3.6)
    );
    for (const y of [1.6, -3])
      ship.add(
        ellipsoid(x(10), y, 4.1, 0.5, 1.7, 0.42, m.shell),
        box(x(10), y - 0.6, 4, 2, 0.8, 0.26, m.accent),
        ellipsoid(x(10), y + 0.5, 4.4, 0.24, 0.5, 0.2, m.glass)
      );
    // Observation lights along the jaw.
    for (let i = 0; i < 5; i++) ship.add(ellipsoid(x(6 - i * 0.75), 10.6 + i * 1.3, 3, 0.26, 0.3, 0.2, m.hot));
  }
  return ship;
}
