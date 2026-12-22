import type * as THREE from 'three';
import { box, ellipsoid } from './kit';
import { cylZ, ringZ, sided, slab } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** The keeper's own hand: a sun behind a lens, held by six golden arms that build and unbuild. */
export function buildArchitect() {
  const m = capitalMaterials({
    shell: '#5b2340',
    coat: '#f4dfae',
    trim: '#d79a36',
    glow: '#ffc14a',
    hot: '#fffbe6',
    ports: '#ffe9a8',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  core.add(cylZ(0, 0, 0, 15.4, 5, m.deep, 12), cylZ(0, 0, 2.8, 14, 1.8, m.shell, 12));
  // Twelve stones around the lens, one of them always missing.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const stone = slab(
      [
        [-2.9, -1.9],
        [2.9, -1.9],
        [3.5, 2.1],
        [-3.5, 2.1],
      ],
      1.8,
      0.4,
      i % 3 ? m.coat : m.trim
    );
    stone.position.set(Math.cos(a) * 12, Math.sin(a) * 12, 4);
    stone.rotation.z = a - Math.PI / 2;
    core.add(stone);
    if (i % 2) core.add(ellipsoid(Math.cos(a) * 14.6, Math.sin(a) * 14.6, 5, 0.6, 0.6, 0.5, m.hot));
  }
  core.add(
    ringZ(0, 0, 5.6, 9.4, 0.8, m.trim),
    cylZ(0, 0, 4.6, 8.9, 2, m.dark, 48),
    ringZ(0, 0, 6, 7.9, 0.34, m.glow),
    ellipsoid(0, 0, 5.4, 7, 7, 2, m.ember),
    ellipsoid(0, 0, 6.8, 3.7, 3.7, 1.5, m.hot)
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const vane = box(Math.cos(a) * 6.4, Math.sin(a) * 6.4, 7.6, 4.6, 0.62, 0.6, m.trim);
    vane.rotation.z = a + 0.5;
    core.add(vane);
  }
  // A spire at the bow and a crown at the stern.
  const spire: Ring[] = [
    [0, 13, 1.6, 4.6, 3.2],
    [0, 20, 1.8, 3.3, 2.8],
    [0, 26, 1.2, 1.7, 1.7],
    [0, 31, 0.4, 0.2, 0.3],
  ];
  core.add(loft(spire, m.shell, { power: 2.6 }), ...shells(spire, [0.04, 0.32, 0.6], [m.coat, m.trim], { lift: 0.5 }));
  core.add(ellipsoid(0, 19.4, 5, 1, 2.6, 0.8, m.glow));
  for (const x of [-8, -4, 0, 4, 8]) {
    const crown: Ring[] = [
      [x * 0.8, -13, 1.2, 1.9, 1.9],
      [x * 1.05, -20, 1.4, 1.5, 1.6],
      [x * 1.3, -30 + Math.abs(x) * 0.6, 0.4, 0.2, 0.2],
    ];
    core.add(loft(crown, x % 8 ? m.trim : m.coat, { power: 2.4, steps: 18, around: 16 }));
  }
  for (const side of [1, -1]) core.add(stump(m, side, 13.6, 0, 0.6, 15, 6), drive(m, side * 7.6, -20, -0.4, 2.2, 5));

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // Three arms, each with an elbow and a blade of light for a finger.
    for (const [i, joints] of (
      [
        [
          [13.4, -8, 1],
          [26, -20, 2.4],
          [40, -25.6, 1],
          [43.6, -13, 0.2],
        ],
        [
          [15, 0, 1.4],
          [28.6, -5.4, 3],
          [41.6, -1, 1.6],
          [40, 14.6, 0.4],
        ],
        [
          [13, 8, 1],
          [23, 12.6, 2.4],
          [32.6, 18, 1.4],
          [26, 29.4, 0.2],
        ],
      ] as [number, number, number][][]
    ).entries()) {
      const [a, b, c, d] = joints;
      const upper = mirrorRings(
        [
          [a[0], a[1], a[2], 2.8, 2.4],
          [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.6, 3.4, 2.6],
          [b[0], b[1], b[2], 2.2, 2],
        ],
        side
      );
      const fore = mirrorRings(
        [
          [b[0], b[1], b[2], 2.2, 2],
          [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2 - 0.8, 2.4, 2.8, 2.2],
          [c[0], c[1], c[2], 1.7, 1.6],
        ],
        side
      );
      const finger = mirrorRings(
        [
          [c[0], c[1], c[2], 1.7, 1.5],
          [(c[0] + d[0]) / 2 + 1.6, (c[1] + d[1]) / 2, 1, 1.9, 1.3],
          [d[0], d[1], d[2], 0.15, 0.2],
        ],
        side
      );
      for (const [part, plate] of [
        [upper, m.coat],
        [fore, m.coat],
        [finger, m.trim],
      ] as const) {
        wing.add(loft(part, m.shell, { power: 3, steps: 20 }));
        wing.add(...shells(part, [0.14, 0.5, 0.88], [plate, i === 1 ? m.trim : plate], { lift: 0.45, power: 3 }));
      }
      for (const [[x, y, z], r] of [
        [b, 2.7],
        [c, 2.1],
      ] as const)
        wing.add(
          cylZ(side * x, y, z + 1.6, r, 2, m.trim, 24),
          ringZ(side * x, y, z + 2.7, r * 0.7, 0.3, m.glow),
          ellipsoid(side * x, y, z + 2.6, r * 0.38, r * 0.38, 0.6, m.hot)
        );
      wing.add(
        conduit(
          [
            [side * (c[0] - 1), c[1] + 1, c[2] + 1.6],
            [side * ((c[0] + d[0]) / 2 + 0.6), (c[1] + d[1]) / 2, 2.4],
            [side * d[0], d[1], 0.8],
          ],
          0.32,
          m.glow
        )
      );
    }
    // A sail of thin gold between the upper arms.
    wing.add(
      slab(
        sided(side, [
          [17, -9],
          [27, -17],
          [38, -22],
          [38.6, -5],
          [28, -8],
          [18, -3.4],
        ]),
        0.5,
        0.1,
        m.trim,
        0.4
      )
    );
    wing.add(
      side > 0 ? turbine(m, 28.6, -5.4, 5.4, 4.8) : battery(m, -28.6, -4.6, 5.4, 4.8, { barrels: 3, length: 13 })
    );
    wing.add(battery(m, side * 22.6, 12.6, 5, 2, { barrels: 2, length: 8 }));
  }
  ship.rotation.z = Math.PI;
  return ship as THREE.Object3D;
}
