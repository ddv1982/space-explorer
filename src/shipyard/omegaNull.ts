import type * as THREE from 'three';
import { ellipsoid } from './kit';
import { cylZ, ringZ } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A crescent around the ship: `u` runs from its stern horn to its bow horn. */
function crescent(from: number, to: number, rx: number, ry: number, widths: readonly number[], z: number): Ring[] {
  return widths.map((w, i) => {
    const u = i / (widths.length - 1);
    const a = from + (to - from) * u;
    return [Math.cos(a) * rx, Math.sin(a) * ry, z - 1.6 * u * u, w, 0.3 + w * 0.5] as const;
  });
}

/** An eclipse that flies. Pale crescents turn about a captive point of nothing. */
export function buildOmegaNull() {
  const m = capitalMaterials({
    shell: '#3b3f7a',
    coat: '#efeaf6',
    trim: '#c9a873',
    glow: '#58c8ff',
    hot: '#eafaff',
    ports: '#9fe0ff',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  // Two ribs close around the hole like the lids of an eye.
  core.add(cylZ(0, 0, -0.6, 13, 4, m.deep, 40), cylZ(0, 0, 1.2, 11.4, 1.6, m.dark, 40));
  for (const side of [1, -1]) {
    const lid: Ring[] = mirrorRings(
      [
        [0.8, -30, 0, 0.5, 0.8],
        [4.6, -20, 1, 3, 2.6],
        [11, -9, 1.8, 3.2, 3.4],
        [13, 1, 2, 2.9, 3.6],
        [10, 12, 1.8, 2.6, 3],
        [4, 22, 1, 1.9, 2.2],
        [0.4, 31, 0, 0.3, 0.4],
      ],
      side
    );
    core.add(loft(lid, m.shell, { power: 3, steps: 46 }));
    core.add(...shells(lid, [0.05, 0.2, 0.36, 0.52, 0.68, 0.86], [m.coat, m.coat, m.shell], { lift: 0.5, power: 3 }));
    core.add(
      conduit(
        mirrorRings(
          [
            [3, -18, 3.4, 0, 0],
            [8.4, -8, 4.6, 0, 0],
            [10, 1, 5, 0, 0],
            [7.6, 10, 4.4, 0, 0],
            [2.4, 20, 2.8, 0, 0],
          ],
          side
        ).map(([x, y, z]) => [x, y, z] as const),
        0.28,
        m.glow
      )
    );
    core.add(stump(m, side, 14.6, -1, 0.4, 13, 6), drive(m, side * 5.6, -24, 0.2, 2.2, 5));
  }
  core.add(drive(m, 0, -25.5, 0.6, 2.6, 6));
  // Bow and stern blades hold the lids shut.
  for (const [from, to] of [
    [12, 30.5],
    [-12, -27],
  ]) {
    const spine: Ring[] = [
      [0, from, 2, 3, 2],
      [0, (from + to) / 2, 2.2, 2.4, 2],
      [0, to, 0.6, 0.3, 0.4],
    ];
    core.add(
      loft(spine, m.deep, { power: 2.4 }),
      ...shells(spine, [0.1, 0.42, 0.74], [m.trim, m.coat], { lift: 0.35 })
    );
  }
  // The hole: light that nearly fell in runs around its edge.
  core.add(
    ellipsoid(0, 0, 3, 7.4, 7.4, 4.4, m.dark),
    ringZ(0, 0, 4.4, 7.7, 0.32, m.hot),
    ringZ(0, 0, 3.8, 9, 0.3, m.ember),
    ringZ(0, 0, 3.4, 10.4, 0.34, m.trim)
  );

  const build = (wing: THREE.Group, side: 1 | -1) => {
    const outer = mirrorRings(crescent(-1.42, 1.22, 39.5, 28.4, [0.2, 2.8, 4.7, 5.2, 4.8, 3.2, 0.15], 1.4), side);
    const inner = mirrorRings(crescent(-1.12, 0.96, 26.4, 19.4, [0.2, 2.2, 3.3, 3.3, 2.2, 0.15], 2.6), side);
    wing.add(loft(outer, m.shell, { power: 2.8, steps: 60 }));
    wing.add(
      ...shells(outer, [0.06, 0.21, 0.36, 0.5, 0.64, 0.79, 0.94], [m.coat, m.coat, m.shell], { lift: 0.5, power: 3 })
    );
    wing.add(loft(inner, m.deep, { power: 2.8, steps: 46 }));
    wing.add(...shells(inner, [0.12, 0.34, 0.66, 0.88], [m.shell, m.coat], { lift: 0.4, power: 2.8 }));
    // Starlight runs along the inside of both crescents.
    for (const [rx, ry, reach, z] of [
      [34.4, 23.8, 1.12, 3.2],
      [23.4, 16.6, 0.86, 4],
    ]) {
      const edge = Array.from({ length: 12 }, (_, i) => {
        const a = -reach + (i / 11) * reach * 1.86;
        return [side * Math.cos(a) * rx, Math.sin(a) * ry, z] as const;
      });
      wing.add(conduit(edge, 0.26, m.glow));
    }
    // Vanes carry the outer crescent. Open sky shows between them.
    for (const a of [-0.86, -0.42, 0.06, 0.5, 0.84]) {
      const at = (r: number): readonly [number, number] => [side * Math.cos(a) * r, Math.sin(a - 0.05) * r * 0.72];
      const [ax, ay] = at(13.6);
      const [bx, by] = at(26);
      const [cx, cy] = at(38);
      const vane: Ring[] = [
        [ax, ay, 0.6, 1.5, 1.2],
        [bx, by, 1.6, 1.2, 1],
        [cx, cy, 0.8, 1.7, 1],
      ];
      wing.add(loft(vane, m.trim, { power: 3, steps: 14, around: 14 }));
      const [lx, ly] = at(39.6);
      wing.add(ellipsoid(lx, ly, 4.2, 0.8, 0.8, 0.5, m.hot));
    }
    wing.add(
      side > 0
        ? turbine(m, 26.4, -1, 4.4, 5.2)
        : battery(m, -26.6, -1.4, 4.8, 4.8, { barrels: 3, length: 12, angle: 0 })
    );
    wing.add(battery(m, side * 34.6, 13.6, 3.8, 2.1, { barrels: 1, length: 7 }));
    wing.add(drive(m, side * 20.6, -24.6, 0.6, 2, 5));
  };
  build(engineWing, 1);
  build(gunWing, -1);
  ship.rotation.z = Math.PI;
  return ship;
}
