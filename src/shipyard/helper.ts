import * as THREE from 'three';
import { ringZ } from './bossKit';
import { aerofoil, craftMaterials, fin, gun, nozzle, type Chord } from './craft';
import { ellipsoid } from './kit';
import { strip } from './lightCraftParts';
import { loft, shells, type Ring } from './loft';

/** The helper: a sheepdog of a drone. One big eye, stub wings and an engine too large for it. */
export function buildHelper() {
  const m = craftMaterials({ shell: '#e4e8e6', coat: '#1d4f57', accent: '#14b892', glow: '#2ff0cf' });
  const ship = new THREE.Group();
  const body: Ring[] = [
    [0, -9.4, 1.6, 1.5, 1.4],
    [0, -5, 2, 2.9, 2.4],
    [0, 1.6, 2.1, 3.3, 2.7],
    [0, 7, 1.9, 2.5, 2.1],
    [0, 11, 1.5, 0.5, 0.6],
  ];
  const wing: Chord[] = [
    [2.2, 2.4, -6.6, 1.5, 1.5],
    [6.4, -1, -7.4, 1.2, 1],
    [10, -5.4, -9.6, 0.7, 0.4],
  ];
  ship.add(
    loft(body, m.shell, { power: 2.3 }),
    ...shells(body, [0.04, 0.24, 0.42], [m.coat, m.accent], { lift: 0.2, power: 2.3 }),
    ellipsoid(0, 5.4, 3.3, 2.1, 2.3, 1.5, m.dark),
    ringZ(0, 5.4, 4.2, 1.6, 0.26, m.edge),
    ellipsoid(0, 5.4, 4, 1.25, 1.25, 1, m.lamp),
    ellipsoid(0.1, 5.7, 4.8, 0.5, 0.5, 0.35, m.hot),
    nozzle(m, 0, -10.6, 1.6, 1.8, 3.8)
  );
  for (const side of [1, -1]) {
    ship.add(
      aerofoil(wing, m.shell, { side }),
      aerofoil(wing, m.accent, { side, span: [0.44, 0.94], chord: [0.18, 0.78], lift: 0.12 }),
      strip(side * 3.4, 1.3, side * 9.4, -5, 0.4, 2.1, m.lamp),
      gun(m, side * 5, 1.8, 1.3, 5.2, 0.42),
      fin(
        m.accent,
        side,
        2,
        2.6,
        [
          [-3.6, 0],
          [-7.4, 3.2],
          [-10, 3.2],
          [-8.4, 0],
        ],
        0.7
      )
    );
  }
  return ship;
}
