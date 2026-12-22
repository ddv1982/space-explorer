import * as THREE from 'three';
import { bandY } from '../bossKit';
import { aerofoil, cockpit, craftMaterials, intake, nozzle, pair, type Chord } from '../craft';
import { box, ellipsoid, podY } from '../kit';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** Arc striker. Two forward tines hold a charge between them; the pilot sits behind the spark gap. */
export function buildTempest() {
  const m = craftMaterials({
    shell: '#dce8f2',
    coat: '#0b55b8',
    accent: '#ffd23c',
    glow: '#46e6ff',
    hot: '#f0ffff',
    glass: '#3ad8ff',
    wear: 0.28,
    calm: 0.95,
  });
  const ship = new THREE.Group();
  const cabin: Ring[] = [
    [0, -16, 1.4, 1.1, 0.9],
    [0, -10, 1.8, 3, 2.2],
    [0, -3, 2, 3.3, 2.6],
    [0, 3, 1.7, 2.4, 2],
    [0, 7.4, 1.2, 0.6, 0.6],
  ];
  const tine: Ring[] = [
    [8.6, -14.4, 1.3, 1, 0.9],
    [9.8, -8, 1.6, 2.1, 1.8],
    [11, 0, 1.6, 1.9, 1.7],
    [10.8, 8, 1.4, 1.35, 1.3],
    [8.9, 14.4, 1.2, 0.8, 0.8],
    [6.4, 19.6, 1, 0.12, 0.14],
  ];
  ship.add(
    loft(cabin, m.shell, { power: 2.4, steps: 34, around: 32 }),
    ...shells(cabin, [0.06, 0.3], [m.coat], { lift: 0.24, power: 2.4 }),
    cockpit(m, 0.6, 3.5, 1.7, 4.4, 1.6),
    strip(0, -5, 0, -12, 0.5, 4.6, m.lamp),
    ...pair(tine, m.coat, { power: 2.4, steps: 44 }),
    ...pair(tine, m.shell, { power: 2.4, from: 0.3, to: 0.52, lift: 0.18, tuck: 0.8, steps: 12 }),
    ...pair(tine, m.shell, { power: 2.4, from: 0.84, to: 0.985, lift: 0.08, tuck: 0.8, steps: 12 }),
    // Capacitor drum at the root of the gap.
    podY(0, 9.4, 1.2, 0.5, 4, m.steel),
    ellipsoid(0, 11.9, 1.2, 0.95, 0.95, 0.95, m.hot)
  );
  for (let i = 0; i < 3; i++) ship.add(bandY(0, 8 + i, 1.2, 1.2 - i * 0.2, 0.2, i === 1 ? m.lamp : m.accent));
  const bridge: Chord[] = [
    [1.6, 3.6, -11, 1.2, 1.7],
    [6, 0.4, -9.8, 1, 1.2],
    [10, 0.6, -10.4, 1, 1.1],
  ];
  const vane: Chord[] = [
    [10.8, -1.4, -10, 1, 1],
    [14, -6.6, -13, 0.7, 0.6],
    [16.6, -12.4, -16.6, 0.2, 0.2],
  ];
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    ship.add(
      aerofoil(bridge, m.shell, { side, steps: 16 }),
      aerofoil(bridge, m.coat, { side, span: [0.3, 0.7], chord: [0.12, 0.42], lift: 0.1 }),
      aerofoil(vane, m.shell, { side, steps: 16 }),
      aerofoil(vane, m.accent, { side, span: [0.5, 0.68], chord: [0.04, 0.95], lift: 0.09 }),
      strip(x(12.6), -4.2, x(16.2), -11.6, 0.24, 1.24, m.lamp),
      intake(m, x(5.4), 1.2, 1.7, 1.2, 1),
      nozzle(m, x(8.8), -16.4, 1.4, 1.5, 4),
      nozzle(m, x(1.6), -17.6, 1.4, 1, 3)
    );
    // Tesla rings climb each tine, brighter towards the gap.
    for (const [px, py, r] of [
      [11.05, 2.2, 1.95],
      [11.05, 4.4, 1.75],
      [10.95, 6.6, 1.6],
      [10.5, 9, 1.4],
      [9.8, 11.3, 1.2],
    ] as const) {
      const coil = new THREE.Group();
      coil.add(bandY(0, 0, 0, r, 0.26, m.steel), bandY(0, 0.42, 0, r * 0.96, 0.16, m.lamp));
      coil.position.set(x(px), py, 1.5);
      coil.rotation.z = side * (py > 7 ? 0.34 : 0.04);
      ship.add(coil);
    }
    ship.add(
      ellipsoid(x(6.5), 19.2, 1.05, 0.42, 0.7, 0.42, m.hot),
      strip(x(9.9), -7.4, x(10.9), -1.4, 0.44, 3.4, m.lamp)
    );
    for (let i = 0; i < 4; i++) ship.add(box(x(2.3), -8 - i, 3.86 - i * 0.16, 1.2, 0.46, 0.3, i % 2 ? m.dim : m.dark));
  }
  return ship;
}
