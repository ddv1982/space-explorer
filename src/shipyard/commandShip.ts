import * as THREE from 'three';
import { cylZ, ringZ, sided, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, turbine, type CapitalMaterials } from './capital';
import { facet } from './craft';
import { box, ellipsoid } from './kit';
import { noseDown } from './lightCraftParts';
import { loft, mirrorRings, shells, type Ring } from './loft';
import { arc, eye, limb, veil, vein, wake } from './makes/veil';

// Command ships fight in three places. The drive sits at x = 24, the battery at x = -24 and the
// reactor at the centre: `Flagship` draws its target rings there.
const DRIVE = 24;
const BATTERY = -24;

/** Reactor well shared by the two built ships. */
function reactor(m: CapitalMaterials, z: number, r: number) {
  const parts: THREE.Object3D[] = [
    cylZ(0, 0, z, r, 1.6, m.dark, 36),
    ringZ(0, 0, z + 0.9, r, r * 0.13, m.trim),
    ellipsoid(0, 0, z + 0.5, r * 0.72, r * 0.72, r * 0.2, m.ember),
    ellipsoid(0, 0, z + 0.8, r * 0.36, r * 0.36, r * 0.24, m.hot),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const rib = box(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, z + 1.1, r * 0.6, r * 0.15, 0.6, m.trim);
    rib.rotation.z = a;
    parts.push(rib);
  }
  return parts;
}

/** Destroyer. The Foundry forges a long fork around a rail and hangs the works on its shoulders. */
function destroyer() {
  const m = capitalMaterials({
    shell: '#77706e',
    coat: '#c4551e',
    trim: '#b08a68',
    glow: '#ff7a2c',
    hot: '#ffe6b0',
    ports: '#ffbd66',
  });
  const hull = new THREE.Group();
  const spine: Ring[] = [
    [0, -24, 0, 4, 2.4],
    [0, -17, 0.6, 8.6, 4],
    [0, -4, 1, 9.6, 5],
    [0, 7, 0.8, 8.6, 4.4],
    [0, 13, 0.4, 5, 2.8],
  ];
  hull.add(loft(spine, m.deep, { power: 3.2 }));
  hull.add(...shells(spine, [0.06, 0.2, 0.34, 0.46], [m.shell, m.coat], { lift: 0.5, power: 3.4 }));
  hull.add(...reactor(m, 5.6, 5.4));
  for (const side of [1, -1]) {
    // Prongs of the fork, with the rail burning between them.
    const prong = mirrorRings(
      [
        [6.4, 2, 1, 3.4, 3.4],
        [7.2, 11, 1.2, 3.2, 3.2],
        [5.6, 19, 0.8, 2.3, 2.4],
        [3.6, 26, 0.2, 0.7, 0.9],
      ],
      side
    );
    hull.add(loft(prong, m.shell, { power: 3 }));
    hull.add(...shells(prong, [0.16, 0.44, 0.7, 0.92], [m.coat, m.shell], { lift: 0.4, power: 3 }));
    hull.add(strand(side * 3.6, 11, side * 2.2, 23, 2, 0.6, m.glow));
    // Stub wing out to the works.
    const wing = mirrorRings(
      [
        [7, -3, 0.4, 9, 3.6],
        [16, -2, 0.7, 9.4, 3.9],
        [27, 0, 0.6, 9, 3.8],
        [35, 3.6, 0.2, 5.4, 2.6],
        [41, 9, -0.2, 1, 0.9],
      ],
      side
    );
    hull.add(loft(wing, m.deep, { power: 3.6, steps: 30 }));
    hull.add(...shells(wing, [0.14, 0.34, 0.76, 0.9], [m.coat, m.shell, m.coat], { lift: 0.5, power: 3.8 }));
    // Horns sweep back past the drives.
    hull.add(
      loft(
        mirrorRings(
          [
            [33, 0, 0, 3.4, 1.8],
            [36.5, -9, 0, 2.6, 1.4],
            [41, -20, -0.4, 0.2, 0.3],
          ],
          side
        ),
        m.coat,
        { power: 2.2 }
      )
    );
    for (let i = 0; i < 4; i++)
      hull.add(
        box(side * 12.6, -8.4 + i * 3, 5, 4.2, 1.6, 1, i % 2 ? m.trim : m.dark),
        box(side * 15.4, -8.4 + i * 3, 4.6, 0.7, 0.8, 0.6, m.glow)
      );
    hull.add(
      conduit(
        [
          [side * 5, -8, 5.8],
          [side * 11, -12, 4.8],
          [side * 19, -7, 4.6],
        ],
        0.6,
        m.trim
      ),
      drive(m, side * 4, -25, 0.4, 2.8, 5.4),
      drive(m, side * 18, -14, 0.2, 2.3, 5)
    );
  }
  hull.add(turbine(m, DRIVE, 0, 4, 6.4));
  hull.add(cylZ(BATTERY, 0, 4.3, 7.2, 1.2, m.trim, 36), battery(m, BATTERY, 0, 5.2, 5, { barrels: 3, length: 14 }));
  return noseDown(hull);
}

/** Carrier. The yard's slab sides, two lit flight decks and a tower between them. */
function carrier() {
  const m = capitalMaterials({
    shell: '#8fa2bb',
    coat: '#2d57a8',
    trim: '#a9b8ca',
    glow: '#55c8ff',
    hot: '#eaffff',
    ports: '#bfe9ff',
  });
  const hull = new THREE.Group();
  hull.add(
    facet(
      [
        [0, 23],
        [8, 15],
        [10, -14],
        [6, -23],
        [-6, -23],
        [-10, -14],
        [-8, 15],
      ],
      -2,
      6,
      0.18,
      m.shell
    ),
    facet(
      [
        [0, 21],
        [4, 15],
        [4.6, 8],
        [-4.6, 8],
        [-4, 15],
      ],
      3.6,
      2.2,
      0.3,
      m.coat
    ),
    ...reactor(m, 4.7, 5.6),
    // The tower, windows forward.
    facet(
      [
        [-3.6, -8],
        [3.6, -8],
        [4.4, -14],
        [2.6, -20],
        [-2.6, -20],
        [-4.4, -14],
      ],
      3.4,
      6,
      0.34,
      m.coat
    ),
    box(0, -10.4, 8.2, 4.2, 0.7, 0.7, m.hot),
    cylZ(0, -15, 10, 1.6, 1.4, m.trim),
    box(0, -15, 11, 6.4, 0.8, 0.8, m.trim)
  );
  for (const side of [1, -1]) {
    const deck = sided(side, [
      [13, 22],
      [30, 25],
      [35.5, 19],
      [41, 4],
      [39, -17],
      [33, -23],
      [14, -20],
    ]);
    hull.add(facet(deck, -2.6, 5, 0.06, m.shell));
    // Dark runway with approach lights, open at the bow where the fighters leave.
    hull.add(box(side * 21, 3, 2.55, 11, 37, 0.5, m.dark), box(side * 21, 21.4, 2.9, 10.6, 1, 0.7, m.glow));
    for (let i = 0; i < 8; i++)
      for (const e of [-1, 1])
        hull.add(box(side * 21 + e * 4.9, 18 - i * 4.6, 2.95, 0.55, 1.7, 0.4, i % 3 ? m.ember : m.glow));
    for (let i = 0; i < 3; i++) hull.add(box(side * 21, 17 - i * 2.8, 2.9, 0.7, 1.4, 0.3, m.trim));
    // Armoured flank and its hangars.
    hull.add(
      facet(
        sided(side, [
          [29, 23],
          [34, 18],
          [39.4, 4],
          [37.6, -16],
          [32, -21],
          [31, -6],
          [31.4, 8],
        ]),
        2.3,
        2.6,
        0.24,
        m.coat
      )
    );
    for (let i = 0; i < 4; i++) hull.add(box(side * 35, 11 - i * 6.4, 5, 2.6, 0.8, 0.4, i % 2 ? m.glow : m.trim));
    hull.add(
      box(side * 12, -4, 0, 6, 22, 3.4, m.deep),
      box(side * 12, 6, 1.9, 4, 1, 0.5, m.ember),
      box(side * 12, -10, 1.9, 4, 1, 0.5, m.ember)
    );
    for (const x of [3.4, 19, 27]) hull.add(drive(m, side * x, -24, -0.4, x < 5 ? 2.6 : 2.2, 4.4));
  }
  hull.add(cylZ(DRIVE, 0, 3, 7.6, 1.2, m.trim, 8), turbine(m, DRIVE, 0, 4.4, 5.6));
  hull.add(cylZ(BATTERY, 0, 3, 7.6, 1.2, m.trim, 8), battery(m, BATTERY, 0, 4.2, 4.8, { barrels: 2, length: 12 }));
  return noseDown(hull);
}

/** Dreadnought. The Veil grew it: a crowned moon around one eye, with a heart on either side. */
function dreadnought() {
  const m = veil('#8f1c56', '#ff5aa4', '#fff0f8', { grain: 1.9, inside: 0.4, bone: '#8f86b4' });
  const hull = new THREE.Group();
  // Mantle: the broad dark body between the horns.
  hull.add(
    loft(
      [
        [0, -24, -0.6, 3, 1.6],
        [0, -15, 0, 13, 3.8],
        [0, -3, 0.6, 17, 5],
        [0, 8, 0.4, 11, 4],
        [0, 17, 0, 4.4, 2.2],
        [0, 25, -0.6, 0.4, 0.5],
      ],
      m.night,
      { power: 2, steps: 60, around: 40 }
    )
  );
  for (const side of [1, -1]) {
    hull.add(
      // Wing crescents, then their pale leading bone.
      limb(
        [
          [side * 6, -9, 0.6],
          [side * 20, -10, 1.2],
          [side * 33, -4, 0.8],
          [side * 40, 8, 0.2],
          [side * 37, 22, -0.4],
        ],
        10.4,
        m.flesh,
        0.46,
        0.44
      ),
      limb(
        [
          [side * 9, 7, 2.6],
          [side * 21, 9.4, 2.6],
          [side * 32, 7, 2.2],
          [side * 38.6, 15, 1],
          [side * 34, 26, 0],
        ],
        3.6,
        m.pearl,
        0.3,
        0.7
      ),
      // Ribs trail from the crescent, longer towards the middle.
      ...[0, 1, 2, 3, 4].map((i) =>
        limb(
          [
            [side * (9 + i * 6.4), -11, 0.4],
            [side * (11 + i * 6.6), -17 + i * 0.7, 0],
            [side * (15 + i * 6.2), -26 + i * 2.6, -0.6],
          ],
          2.5 - i * 0.2,
          i % 2 ? m.pearl : m.flesh,
          0.3,
          0.7
        )
      ),
      // Mandibles close in front of the eye.
      limb(
        [
          [side * 10, 4, 2.4],
          [side * 10.6, 14, 2.4],
          [side * 6, 21, 1.4],
          [side * 1.4, 26, 0],
        ],
        3,
        m.pearl,
        0.36,
        0.8
      ),
      vein(
        [
          [side * 7.6, -4, 5.2],
          [side * 14, -7.6, 5],
          [side * 19, -4, 5.4],
        ],
        0.55,
        m.lamp
      ),
      vein(
        [
          [side * 30, -4, 5],
          [side * 36, 3, 3.6],
          [side * 38.4, 13, 1.8],
        ],
        0.5,
        m.lamp
      ),
      ...wake(m, side * 5, -24, 0.6, 1.8)
    );
  }
  hull.add(
    limb(arc(0, 0, 4.6, Math.PI * 0.62, Math.PI * 2.3, 9.4, 8.4, 13), 2.2, m.pearl, 0.5, 0.7),
    ...eye(m, 0, 0, 5.4, 5.2)
  );
  // The heart that moves it beats in rings. The one that kills has teeth.
  for (const [r, w] of [
    [6.6, 1.5],
    [4.2, 0.8],
  ])
    hull.add(limb(arc(DRIVE, 0, 4.8, 0.4, Math.PI * 2.2, r, r * 0.9, 13), w, r > 5 ? m.pearl : m.dim, 0.5, 0.8));
  hull.add(ellipsoid(DRIVE, 0, 4.8, 2.6, 2.6, 1.8, m.lamp), ellipsoid(DRIVE, 0, 6.2, 1.2, 1.2, 0.9, m.hot));
  hull.add(ellipsoid(BATTERY, 0, 4.2, 5.2, 5.6, 2.8, m.night), ellipsoid(BATTERY, 0.4, 6, 2.4, 2.8, 1.8, m.lamp));
  for (const a of [-0.5, -0.17, 0.17, 0.5]) {
    const x = (d: number) => BATTERY + Math.sin(a) * d;
    hull.add(
      limb(
        [
          [x(2), 1, 5.6],
          [x(9), 8, 6],
          [x(12), 16, 4.6],
        ],
        1.5,
        m.pearl,
        0.3,
        0.9
      ),
      ellipsoid(x(12), 16, 4.8, 0.7, 0.9, 0.7, m.hot)
    );
  }
  return noseDown(hull);
}

export function commandShip(frame: number) {
  return [destroyer, carrier, dreadnought][frame]();
}
