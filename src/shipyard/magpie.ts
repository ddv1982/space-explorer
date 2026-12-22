import * as THREE from 'three';
import { aerofoil, cockpit, craftMaterials, nozzle, type Chord } from './craft';
import { box, ellipsoid } from './kit';
import { noseDown, strip } from './lightCraftParts';
import { loft, shells, type Ring } from './loft';

/** A thief that flies for nobody: black and white panels off other people's ships, and two long claws. */
export function buildMagpie() {
  const m = craftMaterials({
    shell: '#f2f4f2',
    coat: '#1f2636',
    accent: '#12a3b0',
    glow: '#3dffd8',
    hot: '#f2fffa',
    glass: '#ffe27a',
    wear: 0.6,
    metalness: 0.2,
    calm: 0.85,
  });
  const hull = new THREE.Group();
  const body: Ring[] = [
    [0, -13.6, 1.2, 0.3, 0.3],
    [0, -8, 1.5, 1.2, 0.9],
    [0, -2, 1.9, 2.7, 2.1],
    [0, 4, 2, 2.9, 2.3],
    [0, 8.4, 1.8, 1.7, 1.5],
    [0, 11.8, 1.3, 0.2, 0.3],
  ];
  const tail: Chord[] = [
    [0.2, -6.4, -14.8, 1.2, 0.5],
    [2.6, -8.6, -13.2, 1, 0.3],
  ];
  const wing: Chord[] = [
    [2, 4.2, -4.4, 1.7, 1.5],
    [7, 5.4, -3.8, 1.8, 1.1],
    [11.4, 2.6, -5.6, 1.5, 0.7],
    [14.6, -2.8, -8.8, 1, 0.2],
  ];
  hull.add(
    loft(body, m.coat, { power: 2.2 }),
    ...shells(body, [0.42, 0.66], [m.shell], { lift: 0.18, power: 2.2 }),
    cockpit(m, 5.6, 3.5, 1.35, 2.8, 1.2),
    strip(0, -1, 0, -6.4, 0.5, 3.9, m.lamp)
  );
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    hull.add(
      aerofoil(wing, m.coat, { side }),
      aerofoil(wing, m.shell, { side, span: [0.1, 0.94], chord: [0.06, 0.7], lift: 0.12 }),
      aerofoil(wing, m.accent, { side, span: [0.3, 0.97], chord: [0.76, 0.96], lift: 0.12 }),
      aerofoil(tail, m.accent, { side }),
      strip(x(10.6), 2.4, x(14.2), -3, 0.34, 2.1, m.lamp),
      nozzle(m, x(3.4), -7.4, 1.6, 0.95, 2.6),
      // The claws reach well ahead of the beak.
      loft(
        [
          [x(3.4), 3, 0.8, 0.8, 0.7],
          [x(6.2), 7.6, 0.8, 0.75, 0.6],
          [x(5.8), 11.8, 0.9, 0.6, 0.5],
          [x(2.6), 14.2, 1, 0.12, 0.16],
        ],
        m.steel,
        { power: 2.4, steps: 22 }
      ),
      ellipsoid(x(6.1), 8, 1, 1, 1, 0.8, m.edge),
      box(x(5.6), 11.6, 1.5, 0.4, 1.8, 0.3, m.lamp)
    );
  }
  return noseDown(hull);
}
