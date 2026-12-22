import * as THREE from 'three';
import { battery, capitalMaterials, conduit } from './capital';
import { cylZ, frustumZ, noseDown, ringZ } from './bossKit';
import { facet } from './craft';
import { box, ellipsoid, podY } from './kit';
import { loft, shells, type Ring } from './loft';

// Pivots sit at the centre of a 32px tile. Moving parts share a single lit sheet.
export function buildMechanism(frame: number) {
  const m = capitalMaterials({
    shell: '#8696aa',
    coat: '#a9b9cb',
    trim: '#c3ccd4',
    glow: '#ff5428',
    hot: '#ffe7a0',
  });
  const g = new THREE.Group();
  const spin = (count: number, make: (i: number) => THREE.Object3D[], start = 0) => {
    for (let i = 0; i < count; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = start + (i * Math.PI * 2) / count;
      arm.add(...make(i));
      g.add(arm);
    }
  };
  if (frame === 0) {
    g.add(battery(m, 0, 0, 0, 6, { barrels: 2, length: 9 }));
    return noseDown(g);
  }
  if (frame === 1) {
    // Torn armour: two courses over ribs, with a duct still burning.
    g.add(
      facet(
        [
          [-7, 11],
          [2, 13.4],
          [7.6, 7],
          [7, -4],
          [8.4, -9],
          [0, -13.4],
          [-3, -9],
          [-7.4, -8],
        ],
        -1,
        2.6,
        0.12,
        m.deep
      ),
      facet(
        [
          [-5.6, 9.4],
          [1.6, 11.4],
          [5.6, 6.6],
          [5.2, 0.6],
          [-6, 2.4],
        ],
        1.5,
        1.6,
        0.18,
        m.coat
      ),
      facet(
        [
          [-5.8, 0.8],
          [5.2, -1.2],
          [5.8, -8],
          [0.4, -10.6],
          [-2.4, -6.8],
          [-5.6, -6],
        ],
        1.5,
        1.2,
        0.18,
        m.shell
      )
    );
    for (const y of [-5.4, -3.4]) g.add(box(1, y, 3, 5, 0.9, 0.6, m.dark), box(1, y, 3.2, 4, 0.36, 0.5, m.glow));
    g.add(podY(-6.6, 1, 1.4, 0.6, 15, m.trim), box(-1, 7, 3.4, 3.4, 0.7, 0.4, m.trim));
  } else if (frame === 2) {
    const beam: Ring[] = [
      [-13, 0, 0, 5, 1.6],
      [-6, 0, 0.3, 5.8, 2.2],
      [7, 0, 0.3, 5.8, 2.2],
      [13, 0, 0, 3.4, 1.5],
    ];
    g.add(loft(beam, m.deep, { power: 5 }));
    g.add(...shells(beam, [0.04, 0.26, 0.5, 0.74, 0.96], [m.shell, m.coat], { lift: 0.4, power: 5 }));
    g.add(box(0, 0, 2.9, 21, 1.5, 0.7, m.dark), box(0, 0, 3.2, 20, 0.6, 0.4, m.glow));
  } else if (frame === 3) {
    const blade: Ring[] = [
      [-4, -13, 0, 1, 0.6],
      [-1.6, -5, 0.5, 4.2, 1.8],
      [1.4, 4, 0.5, 4.4, 1.7],
      [6.4, 13, 0, 0.4, 0.4],
    ];
    g.add(loft(blade, m.shell, { power: 2.2 }));
    g.add(...shells(blade, [0.12, 0.4, 0.66, 0.88], [m.coat, m.shell], { lift: 0.35, power: 2.4 }));
    g.add(
      conduit(
        [
          [-4.4, -10, 1.4],
          [-3, -2, 2.6],
          [0.4, 6, 2.2],
          [4.4, 11.6, 0.9],
        ],
        0.55,
        m.glow
      ),
      cylZ(-1.4, -3, 2.8, 1.7, 0.9, m.trim)
    );
  } else if (frame === 4) {
    spin(9, (i) => {
      const vane = loft(
        [
          [3.6, 0, 0.4, 1.7, 0.7],
          [8, 1.6, 0.6, 2.5, 0.8],
          [12.4, 4.8, 0.2, 1.4, 0.5],
          [13.4, 6.6, 0, 0.3, 0.2],
        ],
        i % 3 ? m.shell : m.coat,
        { power: 2.2, steps: 16 }
      );
      return [vane, ellipsoid(11.4, 5.4, 0.9, 0.7, 0.7, 0.5, m.glow)];
    });
    g.add(
      frustumZ(0, 0, 1, 3.8, 5, 2.4, m.trim),
      ringZ(0, 0, 2.2, 4, 0.5, m.dark),
      ringZ(0, 0, 2.3, 2.7, 0.4, m.glow),
      ellipsoid(0, 0, 2.2, 1.8, 1.8, 1.2, m.hot)
    );
  } else if (frame === 6) {
    // A blackened socket stays on the hull after the fitting shears away.
    g.add(cylZ(0, 0, -0.4, 10.4, 1.2, m.dark, 11), cylZ(0, 0, 0.3, 5.4, 0.8, m.ember, 9));
    spin(11, (i) => [
      box(8.6, 0, 1, 3 + (i % 3) * 1.3, 2.9 + (i % 2), 1.2, i % 3 ? m.trim : m.deep),
      box(5.4 - (i % 3) * 0.8, 0.6, 1.4, 4 - (i % 3), 0.7, 0.7, m.dark),
      ellipsoid(6 - (i % 4) * 0.7, -0.9, 1.1, 0.9, 0.6, 0.5, i % 2 ? m.glow : m.ember),
    ]);
    g.add(
      conduit(
        [
          [-7, 2, 1],
          [-2, 4, 2.6],
          [2.4, 1, 1.4],
        ],
        0.6,
        m.trim
      ),
      ellipsoid(-1, -1, 0.9, 2.4, 1.8, 0.8, m.hot)
    );
  } else {
    g.add(cylZ(0, 0, 0.4, 10, 2.4, m.dark, 40), ringZ(0, 0, 1.8, 10.2, 1.2, m.trim));
    spin(3, () => [
      ringZ(0, 0, 2.4, 7.4, 0.8, m.glow, 1.4),
      loft(
        [
          [4.6, 0, 1.6, 1.2, 1.2],
          [11.4, 0, 1.8, 2.1, 1.7],
        ],
        m.coat,
        { power: 4, steps: 8 }
      ),
    ]);
    g.add(ellipsoid(0, 0, 1.8, 4.8, 4.8, 2.8, m.glow), ellipsoid(0, 0, 3.4, 2.9, 2.9, 1.8, m.hot));
  }
  return g;
}
