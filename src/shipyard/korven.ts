import * as THREE from 'three';
import { aerofoil, cockpit, craftMaterials, fin, gun, nozzle, type Chord } from './craft';
import { box } from './kit';
import { strip } from './lightCraftParts';
import { loft, shells, type Ring } from './loft';
import { banded, furnace, pipe } from './makes/foundry/kit';

/** Korven's own ship: a Foundry racer with one wing it was built with and one it was not. */
export function buildKorven() {
  const m = craftMaterials({
    shell: '#3b3a44',
    coat: '#24242e',
    accent: '#c3261f',
    glow: '#ff6a2a',
    hot: '#fff0d8',
    glass: '#ff7a3a',
    wear: 0.6,
    metalness: 0.3,
    calm: 0.8,
  });
  const salvage = craftMaterials({ shell: '#aab6c4', coat: '#5a6c88', accent: '#d9a441', glow: '#ff6a2a', wear: 0.7 });
  const ship = new THREE.Group();
  const body: Ring[] = [
    [0, -15, 1.6, 2, 1.7],
    [0, -9, 2, 3.5, 2.7],
    [0, -1, 2.1, 3.3, 2.6],
    [0, 7, 1.8, 2.2, 1.9],
    [0, 14, 1.3, 1.3, 1.1],
    [0, 20.4, 0.9, 0.16, 0.2],
  ];
  const own: Chord[] = [
    [2.4, 5, -9.6, 1.4, 2],
    [8.4, 2.4, -7.6, 1.1, 1.4],
    [15.6, 6.4, 0.2, 0.7, 0.5],
  ];
  const spare: Chord[] = [
    [2.4, 3.6, -10, 1.4, 2],
    [8, -2, -11, 1.1, 1.6],
    [14, -7.6, -12, 0.7, 1.1],
  ];
  ship.add(
    loft(body, m.shell, { power: 2.4, steps: 42 }),
    ...shells(body, [0.04, 0.2, 0.36], [m.coat], { lift: 0.24, power: 2.4 }),
    ...shells(body, [0.66, 0.73, 0.8], [m.accent, m.coat], { lift: 0.12, power: 2.4 }),
    cockpit(m, 5, 3.4, 1.4, 4, 1.35),
    furnace(m, 0, -5.4, 4.4, 2),
    nozzle(m, -2, -16.8, 1.6, 1.7, 4),
    nozzle(m, 2, -16.8, 1.6, 1.7, 4),
    // The wing it was born with, swept forward like a hook.
    aerofoil(own, m.accent, { side: -1 }),
    aerofoil(own, m.coat, { side: -1, span: [0.05, 0.98], chord: [0.01, 0.15], lift: 0.14 }),
    aerofoil(own, m.shell, { side: -1, span: [0.1, 0.42], chord: [0.4, 0.92], lift: 0.12 }),
    strip(-9.4, 0.4, -14.6, 3.6, 0.5, 1.9, m.lamp),
    // The replacement: straight, steel and never repainted.
    aerofoil(spare, salvage.shell, { side: 1 }),
    aerofoil(spare, salvage.coat, { side: 1, span: [0.3, 0.52], chord: [0.12, 0.96], lift: 0.12 }),
    aerofoil(spare, salvage.accent, { side: 1, span: [0.72, 0.8], chord: [0.05, 0.95], lift: 0.12 }),
    box(3.9, -3, 2.9, 2.2, 7.6, 0.5, salvage.steel),
    pipe(
      [
        [1.4, -6.6, 4.4],
        [4.6, -5.8, 3.4],
        [8, -6.6, 2.4],
      ],
      0.42,
      m.steel
    ),
    gun(m, -5.4, 7, 1.2, 8, 0.5),
    gun(m, 5.4, 5.4, 1.2, 8, 0.5)
  );
  for (const side of [1, -1])
    ship.add(
      banded(m, side * 3.7, -11, 2, 1, 6, 4),
      fin(
        side < 0 ? m.accent : salvage.shell,
        side,
        3.4,
        2.6,
        [
          [-8, 0],
          [-13.4, 4.6],
          [-16.4, 4.8],
          [-15, 0],
        ],
        0.62
      )
    );
  return ship;
}
