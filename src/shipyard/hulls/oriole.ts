import * as THREE from 'three';
import { aerofoil, cockpit, craftMaterials, intake, nozzle, pair, type Chord } from '../craft';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** The first survey vessel. Wings of separate feathers around a singing gold breast. */
export function buildOriole() {
  const m = craftMaterials({
    shell: '#f0e2cf',
    coat: '#8f1230',
    accent: '#f5a21e',
    glow: '#ffbe4c',
    hot: '#fff6da',
    glass: '#ff8a52',
    wear: 0.55,
    metalness: 0.2,
    calm: 0.95,
  });
  const ship = new THREE.Group();
  const body: Ring[] = [
    [0, -15, 1.3, 0.8, 0.7],
    [0, -9, 1.7, 2.2, 1.8],
    [0, -1, 2, 3.4, 2.8],
    [0, 6, 1.9, 3, 2.6],
    [0, 11.4, 1.7, 1.7, 1.7],
    [0, 15, 1.4, 1.15, 1.2],
    [0, 20, 0.7, 0.08, 0.1],
  ];
  ship.add(
    loft(body, m.coat, { power: 2.1, steps: 46, around: 34 }),
    ...shells(body, [0.34, 0.45, 0.56], [m.accent, m.shell], { lift: 0.18, power: 2.1 }),
    ...shells(body, [0.86, 0.985], [m.accent], { lift: 0.06, power: 2.1 }),
    cockpit(m, 7.4, 3.5, 1.5, 4.2, 1.5),
    strip(0, -1.4, 0, -10, 0.5, 4.9, m.lamp)
  );
  const nacelle: Ring[] = [
    [3, -15, 1.3, 1.35, 1.2],
    [3.7, -9, 1.7, 1.75, 1.6],
    [4.2, -3, 2, 1.5, 1.3],
    [4.1, 1, 2, 1.1, 0.95],
  ];
  ship.add(...pair(nacelle, m.shell, { power: 2.4, steps: 24 }));
  // The arm of the wing: a long lifted bow that every feather hangs from.
  const arm: Ring[] = [
    [2, 3.4, 1.8, 1.5, 1.3],
    [5.6, 7.6, 2, 1.3, 1.1],
    [9.4, 11.4, 1.9, 1.05, 0.9],
    [12.6, 11, 1.6, 0.85, 0.65],
    [14.6, 7.4, 1.2, 0.12, 0.12],
  ];
  ship.add(
    ...pair(arm, m.coat, { power: 2.3, steps: 36 }),
    ...pair(arm, m.accent, { power: 2.3, from: 0.3, to: 0.46, lift: 0.12, tuck: 0.8, steps: 10 })
  );
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    /** One feather, from its root on the arm out to a rounded tip. */
    const feather = (rx: number, ry: number, length: number, lean: number, w: number, z: number, row: number) => {
      const blade: Ring[] = [
        [0, 0, 0, w * 0.5, 0.2],
        [0, -length * 0.35, 0.1, w, 0.24],
        [0, -length * 0.75, 0, w * 0.82, 0.18],
        [0, -length, -0.1, w * 0.06, 0.05],
      ];
      const plume = new THREE.Group();
      plume.add(
        loft(blade, row ? m.accent : m.shell, { power: 2.2, steps: 16, around: 16 }),
        ...shells(blade, [0.72, 0.98], [m.coat], { lift: 0.05, power: 2.2 }),
        strip(0, -length * 0.12, 0, -length * 0.66, 0.16, 0.34, m.lamp)
      );
      plume.position.set(x(rx), ry, z);
      plume.rotation.set(0.05, side * 0.16, side * lean);
      return plume;
    };
    // Flight feathers underneath, coverts over them.
    for (let i = 0; i < 8; i++) {
      const u = i / 7;
      ship.add(
        feather(5.4 + u * 7.8, 6.4 + 4 * Math.sin(u * 2.3), 12 + u * 5.4, 0.02 + u * 0.24, 1.15, 0.9 - i * 0.07, 0)
      );
    }
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      ship.add(feather(5 + u * 7.6, 7 + 4 * Math.sin(u * 2.3), 6 + u * 1.6, 0.02 + u * 0.24, 1.1, 1.75 - i * 0.05, 1));
    }
    const tail: Chord[] = [
      [1, -11, -16, 1.2, 0.8],
      [4.6, -14, -19.4, 0.9, 0.5],
      [7.4, -17.6, -20.6, 0.6, 0.2],
    ];
    ship.add(
      aerofoil(tail, m.coat, { side, steps: 14 }),
      aerofoil(tail, m.accent, { side, span: [0.5, 0.97], chord: [0.06, 0.4], lift: 0.09 }),
      intake(m, x(4.1), 2, 2, 1.1, 0.95, 2.4),
      nozzle(m, x(2.9), -16.8, 1.3, 1.35, 3.8),
      strip(x(4.2), -2.4, x(3.9), -8.6, 0.4, 3.5, m.lamp)
    );
  }
  return ship;
}
