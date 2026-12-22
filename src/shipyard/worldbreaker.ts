import type * as THREE from 'three';
import { box, ellipsoid } from './kit';
import { bandY, cylZ, ringZ, sided, slab } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A machine that opens planets: a drill as long as the ship, held between two great splitting jaws. */
export function buildWorldbreaker() {
  const m = capitalMaterials({
    shell: '#46343a',
    coat: '#e2702a',
    trim: '#c79a62',
    glow: '#ff7a1c',
    hot: '#fff0c4',
    ports: '#ffc069',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const keel: Ring[] = [
    [0, -30, 0, 5.4, 3.4],
    [0, -22, 0.8, 9.6, 5],
    [0, -10, 1.2, 11.4, 5.8],
    [0, 3, 1.2, 10.6, 5.6],
    [0, 11, 1, 8.4, 5],
  ];
  core.add(loft(keel, m.deep, { power: 5, steps: 40 }));
  core.add(...shells(keel, [0.03, 0.22, 0.44], [m.shell, m.coat], { lift: 0.6, power: 5 }));
  core.add(...shells(keel, [0.72, 0.97], [m.coat], { lift: 0.6, power: 4.6 }));
  // The furnace that drives the drill.
  core.add(
    cylZ(0, -1, 6, 7.8, 2.4, m.dark, 12),
    ringZ(0, -1, 7.4, 7, 0.9, m.trim),
    ellipsoid(0, -1, 7, 5.4, 5.4, 1.3, m.ember),
    ellipsoid(0, -1, 7.8, 2.8, 2.8, 1.2, m.hot)
  );
  for (let i = 0; i < 6; i++) {
    const claw = box(Math.cos((i * Math.PI) / 3) * 5.6, -1 + Math.sin((i * Math.PI) / 3) * 5.6, 8.4, 3, 1.1, 1, m.trim);
    claw.rotation.z = (i * Math.PI) / 3;
    core.add(claw);
  }
  // Drill: a cone of cutting rings that ends in white heat.
  const cone: Ring[] = [
    [0, 10, 1, 7, 5.6],
    [0, 17, 1, 5.4, 4.6],
    [0, 24, 0.8, 3, 2.8],
    [0, 30.6, 0.4, 0.3, 0.3],
  ];
  core.add(loft(cone, m.trim, { power: 2, steps: 30 }));
  for (let i = 0; i < 7; i++) {
    const r = 7.3 - i * 0.98;
    const y = 11 + i * 2.7;
    const ring = bandY(0, y, 1, r, 0.62, i % 2 ? m.dark : m.coat);
    ring.rotation.z += 0.16;
    core.add(ring);
    for (let k = 0; k < 5; k++) {
      const a = (k / 4) * Math.PI;
      core.add(ellipsoid(Math.cos(a) * r, y + 0.16 * Math.cos(a) * r, 1 + Math.sin(a) * r, 0.62, 0.9, 0.62, m.trim));
    }
  }
  core.add(ellipsoid(0, 29.4, 0.8, 1.1, 1.7, 1.1, m.hot));
  for (const side of [1, -1]) {
    core.add(stump(m, side, 11.8, -7, 0.6, 17, 7), drive(m, side * 5.4, -27, 0.4, 2.9, 6));
    core.add(box(side * 8.7, -16, 5.4, 2, 7, 1.6, m.trim), box(side * 8.7, -16, 6.3, 1, 5.4, 0.4, m.glow));
    core.add(battery(m, side * 7.4, 7.4, 5.4, 1.7, { barrels: 1, length: 6 }));
  }

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // Hydraulic arms carry each jaw. The ground shows between them.
    for (const [y0, y1, w] of [
      [-15, -18, 2],
      [-6, -7, 2.5],
      [3, 4, 1.9],
    ]) {
      const arm = mirrorRings(
        [
          [12, y0, 0.8, w, 1.9],
          [18, (y0 + y1) / 2, 1.8, w * 0.72, 1.4],
          [25, y1, 1, w, 1.9],
        ],
        side
      );
      wing.add(loft(arm, m.shell, { power: 4, steps: 14 }));
      wing.add(...shells(arm, [0.3, 0.7], [m.trim], { lift: 0.3, power: 3 }));
    }
    const jaw = mirrorRings(
      [
        [29, -28, 0, 4.4, 2.8],
        [32.4, -18, 0.8, 8.4, 4.8],
        [34, -5, 1, 8.8, 5.2],
        [33.4, 7, 0.8, 7.4, 4.6],
        [28.6, 18, 0.4, 5.2, 3.4],
        [20.4, 27, -0.2, 2.6, 2],
        [14.6, 30.4, -0.6, 0.3, 0.4],
      ],
      side
    );
    wing.add(loft(jaw, m.deep, { power: 4.4, steps: 54 }));
    wing.add(
      ...shells(jaw, [0.03, 0.17, 0.31, 0.46, 0.6, 0.74, 0.88], [m.coat, m.shell, m.coat], { lift: 0.6, power: 4.6 })
    );
    // Teeth line the inside of the jaw, glowing where they have been at work.
    for (const [x, y, a] of [
      [25.4, -12, 0.1],
      [25.2, -1.6, 0],
      [25.2, 7.4, -0.24],
      [22.6, 15.4, -0.5],
      [18.4, 21.6, -0.74],
    ]) {
      const tooth = slab(
        sided(side, [
          [2.8, -2.6],
          [-3.2, 0.4],
          [2.8, 2.6],
        ]),
        2,
        0.3,
        m.trim
      );
      tooth.position.set(side * x, y, 1.4);
      tooth.rotation.z = side * a;
      wing.add(tooth, ellipsoid(side * (x - 1.7), y + 0.3, 3.2, 1.1, 0.7, 0.6, m.hot));
    }
    // Slag runs in open channels along the armour.
    wing.add(
      conduit(
        mirrorRings(
          [
            [32.8, -22, 5.6, 0, 0],
            [36.4, -10, 6.8, 0, 0],
            [36.6, 3, 6.6, 0, 0],
            [32, 14, 5, 0, 0],
          ],
          side
        ).map(([x, y, z]) => [x, y, z] as const),
        0.5,
        m.glow
      )
    );
    for (let i = 0; i < 5; i++) wing.add(box(side * 41.6, -16 + i * 6, 2, 1.2, 3.4, 2.4, i % 2 ? m.glow : m.dark));
    wing.add(
      side > 0
        ? turbine(m, 31.6, -13, 5.8, 5.4)
        : battery(m, -31.6, -11, 5.8, 5.2, { barrels: 3, length: 13, angle: 0.02 })
    );
    wing.add(drive(m, side * 26.6, -27, 0.2, 2.3, 5), drive(m, side * 32.4, -28.4, 0.2, 2.7, 5.4));
  }
  ship.rotation.z = Math.PI;
  return ship as THREE.Object3D;
}
