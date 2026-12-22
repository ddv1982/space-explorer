import * as THREE from 'three';
import { box, ellipsoid, podY } from './kit';
import { cylZ, ringZ } from './bossKit';
import { conduit } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';
import { arcRings, civilMaterials, girder, hullOf, tank, thruster } from './works';

const SHIP: Ring[] = [
  [0, -37, 0, 4.6, 3.4],
  [0, -26, 0.4, 8.4, 5],
  [0, -8, 0.6, 9.6, 5.6],
  [0, 10, 0.6, 9, 5.2],
  [0, 25, 0.2, 6, 3.8],
  [0, 38, -0.4, 1.2, 1.2],
];

/** An open slip with a hull half plated inside it, and welders at work on the bow. */
function slip() {
  const m = civilMaterials({ coat: '#d8762c' });
  const root = new THREE.Group();
  root.add(loft(SHIP, m.deep, { power: 3, from: 0.02, to: 0.6, steps: 40 }));
  root.add(...shells(SHIP, [0.03, 0.14, 0.25, 0.36, 0.44], [m.plain, m.shell, m.coat], { lift: 0.5, power: 3.2 }));
  // Ahead of the plating only frames and stringers stand.
  for (let i = 0; i < 9; i++) {
    const t = 0.46 + i * 0.056;
    root.add(loft(SHIP, m.steel, { power: 3, from: t, to: t + 0.011, steps: 2, lift: 0.3 }));
  }
  for (const [side, up] of [
    [-1, 0],
    [1, 0],
    [0.55, 0.8],
    [-0.55, 0.8],
  ])
    root.add(
      conduit(
        SHIP.slice(2).map(([x, y, z, w, h]) => [x + side * w, y, z + up * h] as const),
        0.32,
        m.steel
      )
    );
  root.add(...thruster(-3.4, -37.5, 0, 2.6, m), ...thruster(3.4, -37.5, 0, 2.6, m));
  for (const side of [1, -1]) {
    const x = side * 22;
    root.add(girder([x, -41, -3], [x, 41, -3], 4, m.steel, m.dark));
    root.add(girder([side * 15, -40, -9], [side * 15, 40, -9], 2.4, m.steel, m.dark));
    for (let j = 0; j < 6; j++) {
      const y = -33 + j * 13.2;
      root.add(
        box(x + side * 1.6, y, 0, 6, 7.4, 4.4, j % 3 ? m.shell : m.coat),
        box(x + side * 1.6, y, 2.5, 3, 5.2, 0.8, m.dark),
        box(x + side * 1.6, y + 2, 3, 2, 0.5, 0.4, m.lamp),
        girder([x, y, -3], [side * 15, y, -9], 1.4, m.steel, m.dark)
      );
      if ((j + (side > 0 ? 0 : 1)) % 2) continue;
      // Folding arms reach over the hull.
      const reach = 8.5 + (j % 3);
      root.add(
        cylZ(x - side * 2.6, y, 3, 1.5, 4, m.coat),
        girder([x - side * 2.6, y, 5], [side * (reach + 4), y + 3, 11], 0.9, m.coat, m.dark),
        girder([side * (reach + 4), y + 3, 11], [side * reach * 0.62, y + 4, 7], 0.7, m.plain, m.dark),
        ellipsoid(side * (reach + 4), y + 3, 11, 0.9, 0.9, 0.9, m.steel)
      );
      if (j > 2) root.add(ellipsoid(side * reach * 0.6, y + 4, 6.6, 0.8, 0.8, 0.8, m.hot));
    }
  }
  for (const y of [-40, 0, 40]) root.add(girder([-22, y, -8], [22, y, -8], 2.2, m.steel, m.dark));
  root.rotation.set(-0.62, 0.34, -0.86);
  return root;
}

/** A carrier with its back broken. The decks inside are open to space. */
function wreck() {
  const m = civilMaterials({ coat: '#7d4129', lamp: '#ff9a4a', port: '#ff8a3c' });
  const root = new THREE.Group();
  const hull: Ring[] = [
    [0, -42, 0, 6, 4],
    [0, -30, 0.6, 11.4, 6],
    [0, -10, 1, 12.6, 6.6],
    [0, 12, 1, 11.6, 6],
    [0, 30, 0.4, 8, 4.4],
    [0, 42, -0.4, 2.2, 1.6],
  ];
  for (const stern of [true, false]) {
    const half = new THREE.Group();
    const [from, to] = stern ? [0.01, 0.46] : [0.55, 0.99];
    const cuts = stern ? [0.02, 0.12, 0.22, 0.31, 0.4] : [0.6, 0.69, 0.78, 0.87, 0.97];
    half.add(loft(hull, m.deep, { power: 3.4, from, to, steps: 30 }));
    half.add(...shells(hull, cuts, [m.steel, m.plain, m.steel, m.coat], { lift: 0.6, power: 3.6 }));
    const cut = stern ? -4 : 5;
    const out = stern ? 1 : -1;
    // Floors, bulkheads and burning ducts across the break.
    for (let k = -2; k <= 2; k++) {
      half.add(box(0, cut + out * 1.4, k * 2.1 + 1, 21 - Math.abs(k) * 3, 4 + ((k + 5) % 3) * 1.6, 0.5, m.steel));
      half.add(box(k * 4.1, cut + out * (1.6 + (Math.abs(k) % 2)), 1, 0.5, 5, 9, m.dark));
      half.add(ellipsoid(k * 4.2 + 1.8, cut + out * 0.8, 1 + (k % 2) * 2.4, 1.1, 0.8, 0.7, m.burn));
    }
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * 11.4, 1 + Math.sin(a) * 5.8];
      half.add(
        conduit(
          [
            [x, cut - out * 1.5, z],
            [x * 1.03, cut + out * (2 + (k % 3)), z * 1.1],
            [x * (0.86 + 0.09 * (k % 4)), cut + out * (4.4 + ((k * 2) % 5)), z * (1.5 - 0.3 * (k % 3))],
          ],
          0.34,
          m.steel
        )
      );
    }
    for (const side of [1, -1]) {
      const pod: Ring[] = [
        [12.6, stern ? -34 : 10, 0, 2.6, 2.4],
        [14, stern ? -24 : 18, 0, 3.6, 3],
        [12.4, stern ? -11 : 28, 0, 2.2, 2],
      ];
      half.add(...hullOf(mirrorRings(pod, side), [0.05, 0.36, 0.66, 0.95], m, [m.coat, m.steel]));
    }
    if (stern) {
      // The island still stands, its windows half dark.
      half.add(
        box(6.4, -20, 9.6, 5.4, 11, 5, m.shell),
        box(6.4, -18, 13.4, 3.8, 6, 3, m.plain),
        box(6.4, -14.9, 13.8, 3.4, 0.4, 1, m.lamp),
        girder([6.4, -21, 14], [7.6, -23, 23], 0.8, m.steel, m.dark)
      );
      for (const x of [-6, 0, 6]) half.add(podY(x, -43, 0, 2.7, 5, m.dark), podY(x, -40.6, 0, 3.1, 1.2, m.steel));
    } else half.add(box(-3, 20, 6.4, 3, 20, 0.4, m.dark), box(-3, 20, 6.8, 0.5, 17, 0.3, m.dim));
    half.position.set(stern ? -3.6 : 4, stern ? -3.4 : 4.6, stern ? 0 : 1.6);
    half.rotation.set(stern ? 0.04 : -0.14, stern ? 0.05 : -0.2, stern ? -0.17 : 0.2);
    root.add(half);
  }
  root.rotation.set(-0.5, -0.36, 0.98);
  return root;
}

/** Tank farm around a cracking tower, with waste gas burning off. */
function refinery() {
  const m = civilMaterials({ coat: '#d8762c' });
  const root = new THREE.Group();
  root.add(cylZ(0, 0, 0, 7.4, 26, m.deep), cylZ(0, 0, -3, 9.4, 8, m.shell), cylZ(0, 0, 8, 8.4, 4, m.coat));
  for (const [z, r] of [
    [2.4, 9.2],
    [11, 7],
    [14, 5.4],
  ])
    root.add(ringZ(0, 0, z, r, 0.55, m.steel), ringZ(0, 0, z + 0.7, r - 0.2, 0.2, m.lamp));
  root.add(cylZ(0, 0, 16, 4.6, 6, m.plain), cylZ(0, 0, 22, 1.6, 8, m.steel), cylZ(0, 0, 26.5, 1.1, 1, m.hot));
  const rim = arcRings(33, 2.6, 2.4);
  root.add(
    loft(rim, m.deep, { power: 3, steps: 110 }),
    ...shells(
      rim,
      Array.from({ length: 17 }, (_, i) => i / 16),
      [m.steel, m.shell, m.steel, m.coat],
      {
        lift: 0.5,
        power: 3.4,
      }
    ),
    loft(arcRings(33, 0.4, 0.3, 0, Math.PI * 2, 3.3), m.lamp, { steps: 110, around: 8 })
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    root.add(
      girder([c * 8, s * 8, -2], [c * 31, s * 31, -1], 2, m.steel, m.dark),
      tank(c * 20.5, s * 20.5, 4, i % 2 ? 5 : 6, m, i % 4 === 1 ? m.coat : m.plain),
      conduit(
        [
          [c * 8, s * 8, 9],
          [c * 13, s * 13, 9.6],
          [c * 17, s * 17, 7.5],
        ],
        0.55,
        m.gold
      )
    );
    if (i % 2) continue;
    // Tankers hang from the outer locks.
    const ship = new THREE.Group();
    const body: Ring[] = [
      [0, -7, 0, 1.6, 1.6],
      [0, -3, 0, 2.6, 2.4],
      [0, 4, 0, 2.6, 2.4],
      [0, 8, 0, 0.7, 0.8],
    ];
    ship.add(...hullOf(body, [0.06, 0.4, 0.7, 0.96], m, [m.plain, m.coat]), ...thruster(0, -7.4, 0, 1.4, m));
    ship.position.set(c * 41, s * 41, 0);
    ship.rotation.z = a - Math.PI / 2 + 0.3;
    root.add(ship, girder([c * 34, s * 34, 0], [c * 39, s * 39, 0], 1.2, m.steel, m.dark));
  }
  root.rotation.set(-0.86, 0.2, 0.12);
  return root;
}

// Non-interactive models seen below the flight plane.
export function buildFrontier(variant: number) {
  return [slip, wreck, refinery][variant]();
}
