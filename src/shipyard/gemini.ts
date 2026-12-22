import type * as THREE from 'three';
import { ellipsoid } from './kit';
import { cylZ, ringZ } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A long-winged skimmer cut from ice. Two were built, each the other's reflection. */
export function buildGemini() {
  const m = capitalMaterials({
    shell: '#3a5c9c',
    coat: '#dff2ff',
    trim: '#e7a9c9',
    glow: '#7fe0ff',
    hot: '#f4fdff',
    ports: '#ffc2e2',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();
  const body: Ring[] = [
    [0, -26, 0, 3, 2.2],
    [0, -17, 0.8, 7, 4],
    [0, -4, 1.2, 9, 5],
    [0, 9, 1, 6.6, 4],
    [0, 21, 0.4, 3.2, 2.4],
    [0, 31, 0, 0.3, 0.3],
  ];
  core.add(loft(body, m.shell, { power: 2.4, steps: 44 }));
  core.add(...shells(body, [0.04, 0.19, 0.34], [m.coat, m.shell], { lift: 0.6, power: 2.6 }));
  core.add(...shells(body, [0.6, 0.76, 0.96], [m.coat, m.coat], { lift: 0.55, power: 2.4 }));
  core.add(
    cylZ(0, -1, 5.4, 6.6, 1.8, m.dark, 40),
    ringZ(0, -1, 6.4, 6.1, 0.55, m.coat),
    ellipsoid(0, -1, 6.2, 4.4, 4.4, 1.2, m.ember),
    ellipsoid(0, -1, 7, 2.2, 2.2, 1, m.hot),
    ellipsoid(0, 13.4, 4, 1.5, 4.2, 1.1, m.glow)
  );
  for (const side of [1, -1]) core.add(stump(m, side, 9.4, -4, 0.6, 13, 6), drive(m, side * 3.4, -22.6, 0.4, 2.4, 5.4));

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // Three blades to a wing, like light split on the edge of a crystal.
    for (const [i, rings] of (
      [
        [
          [8.6, -8, 1.4, 5.2, 3],
          [20, -12, 1, 5.6, 2.6],
          [33, -20, 0, 3.4, 1.6],
          [43.4, -30, -1, 0.2, 0.3],
        ],
        [
          [9, 2, 1.8, 4.2, 2.8],
          [20, 1, 1.6, 4.6, 2.4],
          [32, -5, 0.6, 2.8, 1.5],
          [42.6, -14.4, -0.6, 0.2, 0.3],
        ],
        [
          [6.6, 10, 1.4, 2.6, 2.2],
          [16, 13, 1.2, 3, 1.8],
          [26, 12, 0.6, 1.9, 1.2],
          [36.4, 5.6, 0, 0.2, 0.3],
        ],
      ] as Ring[][]
    ).entries()) {
      const blade = mirrorRings(rings, side);
      wing.add(loft(blade, i === 1 ? m.shell : m.deep, { power: 2.3, steps: 34 }));
      wing.add(...shells(blade, [0.1, 0.36, 0.62, 0.9], [m.coat, i ? m.coat : m.trim], { lift: 0.4, power: 2.4 }));
      wing.add(
        conduit(
          rings.map(([x, y, z, w]) => [side * x, y - w * 0.96, z + 1.1] as const),
          0.32,
          m.glow
        )
      );
    }
    wing.add(
      side > 0 ? turbine(m, 20.6, -9.6, 3.6, 4.6) : battery(m, -20.6, -8.4, 3.8, 4.4, { barrels: 2, length: 13 })
    );
    wing.add(battery(m, side * 16.6, 12.4, 2.8, 1.6, { barrels: 1, length: 7 }), drive(m, side * 13, -17.4, 0.6, 2, 5));
  }
  ship.rotation.z = Math.PI;
  return ship as THREE.Object3D;
}
