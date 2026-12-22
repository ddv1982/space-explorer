import * as THREE from 'three';
import { bandY } from '../bossKit';
import { aerofoil, cockpit, craftMaterials, intake, nozzle, pair, type Chord } from '../craft';
import { box, podY } from '../kit';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** Escort gunboat. A walled keel between two siege guns, wearing its armour in courses. */
export function buildBastion() {
  const m = craftMaterials({
    shell: '#c9d2de',
    coat: '#1d3f86',
    accent: '#f07a12',
    glow: '#ff8420',
    hot: '#fff1d0',
    glass: '#27a8e0',
    wear: 0.5,
    metalness: 0.2,
    calm: 0.75,
  });
  const ship = new THREE.Group();
  const keel: Ring[] = [
    [0, -15.6, 1.4, 2.6, 1.4],
    [0, -10, 1.8, 4.4, 2.5],
    [0, -2, 2, 4.9, 3],
    [0, 5, 1.8, 4.3, 2.9],
    [0, 11, 1.2, 3.2, 2.1],
    [0, 15.4, 0.6, 1.9, 1],
  ];
  ship.add(
    loft(keel, m.coat, { power: 4, steps: 34, around: 36 }),
    ...shells(keel, [0.05, 0.2, 0.36], [m.shell, m.accent], { lift: 0.36, power: 4 }),
    // A double prow: this ship is built to stand in front of others.
    ...shells(keel, [0.72, 0.86, 0.99], [m.shell, m.accent], { lift: 0.42, power: 4 }),
    cockpit(m, 4.6, 4.5, 1.9, 4.1, 1.5),
    box(0, -4.4, 5.1, 3.6, 5.6, 0.5, m.dark)
  );
  for (let i = 0; i < 5; i++) ship.add(box(0, -2.4 - i, 5.42, 3, 0.4, 0.3, i === 2 ? m.lamp : m.steel));

  const pauldron: Chord[] = [
    [3, 6.6, -12.4, 0.6, 2.4],
    [9, 7.6, -13.4, 0.6, 2.8],
    [13.6, 5, -11.6, 0.2, 2.4],
    [16.2, 0.8, -7.2, -0.3, 1.5],
  ];
  const siege: Ring[] = [
    [9.4, -14.4, 1.8, 1.7, 1.3],
    [9.5, -9, 2.2, 2.7, 2.1],
    [9.5, -1, 2.5, 2.9, 2.4],
    [9.4, 6, 2.4, 2.5, 2.1],
    [9.3, 11, 2.2, 1.7, 1.6],
  ];
  ship.add(
    ...pair(siege, m.shell, { power: 3.6, steps: 28 }),
    ...pair(siege, m.coat, { power: 3.6, from: 0.05, to: 0.25, lift: 0.3, tuck: 0.8, steps: 10 }),
    ...pair(siege, m.accent, { power: 3.6, from: 0.7, to: 0.84, lift: 0.26, tuck: 0.8, steps: 10 })
  );
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    ship.add(
      aerofoil(pauldron, m.coat, { side, steps: 24 }),
      // Three overlapping shoulder courses, each one riding over the next.
      aerofoil(pauldron, m.shell, { side, span: [0.62, 0.98], chord: [0.02, 0.3], lift: 0.5 }),
      aerofoil(pauldron, m.accent, { side, span: [0.62, 0.98], chord: [0.36, 0.5], lift: 0.42 }),
      aerofoil(pauldron, m.shell, { side, span: [0.62, 0.98], chord: [0.56, 0.93], lift: 0.4 }),
      strip(x(15.2), -0.6, x(15.2), -6, 0.4, 1.7, m.lamp),
      // Siege gun: jacket, recoil sleeve and a slotted brake.
      podY(x(9.3), 13, 2.3, 1.05, 6, m.steel),
      podY(x(9.3), 16.6, 2.3, 0.72, 4, m.dark),
      podY(x(9.3), 18.7, 2.3, 1.12, 1.7, m.edge),
      podY(x(9.3), 19.6, 2.3, 0.6, 0.4, m.hot),
      bandY(x(9.3), 18.7, 2.3, 1.14, 0.18, m.dark),
      bandY(x(9.3), 13.4, 2.3, 1.1, 0.2, m.lamp),
      bandY(x(9.3), 11.8, 2.3, 1.3, 0.24, m.edge),
      box(x(9.5), -0.6, 4.86, 2.3, 6.4, 0.4, m.dark),
      intake(m, x(5.6), 7.2, 2, 1.1, 1.3),
      nozzle(m, x(5.2), -17.2, 1.6, 2.1, 4.6),
      nozzle(m, x(10.4), -15.8, 1.8, 1.15, 3)
    );
    for (let i = 0; i < 6; i++)
      ship.add(box(x(9.5), 2 - i * 1.05, 5.12, 1.9, 0.42, 0.3, i % 3 === 1 ? m.lamp : m.steel));
    // Reload rails and bolted braces between keel and gun.
    for (const y of [-8.6, 1.4, 7.4]) ship.add(box(x(6.4), y, 3.5, 3.2, 1.1, 1, m.steel));
    ship.add(strip(x(5.9), 5.6, x(5.9), -11, 0.42, 3.4, m.dim));
  }
  return ship;
}
