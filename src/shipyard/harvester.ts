import type * as THREE from 'three';
import { box, ellipsoid } from './kit';
import { cylZ, ringZ, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A trawler for living things: a processing hull under gallows of hooks, with line on four great reels. */
export function buildHarvester() {
  const m = capitalMaterials({
    shell: '#2d3d4c',
    coat: '#d9d3b8',
    trim: '#8f6a4a',
    glow: '#3dffb0',
    hot: '#eafff2',
    ports: '#a8ffd0',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const hold: Ring[] = [
    [0, -29, 0, 6.4, 3.4],
    [0, -20, 0.8, 11, 5],
    [0, -6, 1.2, 12, 5.6],
    [0, 8, 1.2, 10.4, 5.2],
    [0, 18, 0.8, 7.4, 4],
    [0, 25, 0.4, 5, 2.8],
  ];
  core.add(loft(hold, m.deep, { power: 4.6, steps: 44 }));
  core.add(...shells(hold, [0.03, 0.2, 0.36], [m.shell, m.coat], { lift: 0.6, power: 4.6 }));
  core.add(...shells(hold, [0.7, 0.84, 0.98], [m.coat, m.shell], { lift: 0.55, power: 4.2 }));
  // Ribs of whatever it caught first, bolted over the hold.
  for (let i = 0; i < 6; i++) {
    const y = -17 + i * 6.2;
    if (Math.abs(y - 1) < 6) continue;
    const w = 12.4 - Math.abs(y + 4) * 0.12;
    core.add(
      conduit(
        [
          [-w, y - 1.4, 1.4],
          [-w * 0.6, y, 6.4],
          [0, y + 1.2, 7.8],
          [w * 0.6, y, 6.4],
          [w, y - 1.4, 1.4],
        ],
        0.82,
        m.coat
      )
    );
  }
  // The lamp that calls them.
  core.add(
    cylZ(0, 1, 6.4, 6.6, 2.4, m.dark, 40),
    ringZ(0, 1, 7.8, 6.2, 0.8, m.trim),
    ellipsoid(0, 1, 7.6, 4.8, 4.8, 1.5, m.ember),
    ellipsoid(0, 1, 8.6, 2.4, 2.4, 1.1, m.hot)
  );
  // An open maw at the bow, with light far down inside.
  core.add(box(0, 25.4, 1.6, 8.6, 1.6, 3, m.dark), box(0, 25.8, 1.4, 6.8, 1, 1.8, m.glow));
  for (const side of [1, -1]) {
    const tusk = mirrorRings(
      [
        [5.8, 20, 1, 2, 2],
        [8.6, 25.6, 1, 1.5, 1.5],
        [6.8, 29.6, 0.6, 0.8, 0.9],
        [3.2, 30.8, 0.4, 0.15, 0.2],
      ],
      side
    );
    core.add(loft(tusk, m.coat, { power: 2.2, steps: 20, around: 16 }));
    core.add(stump(m, side, 12.6, -3, 0.6, 16, 6.4), drive(m, side * 4.6, -26.4, 0.2, 2.8, 5.6));
  }

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // Two booms, braced like gallows.
    for (const [ya, yb, w] of [
      [-13, -19, 2.4],
      [6, 3, 2.1],
    ]) {
      const boom = mirrorRings(
        [
          [12.4, ya, 1, w, 2],
          [25, (ya + yb) / 2 + 1, 2.2, w * 0.86, 1.7],
          [39, yb, 1.4, w * 0.7, 1.4],
        ],
        side
      );
      wing.add(loft(boom, m.shell, { power: 4.4, steps: 24 }));
      wing.add(...shells(boom, [0.16, 0.38, 0.62, 0.86], [m.coat, m.trim], { lift: 0.4, power: 4 }));
    }
    for (const [x0, y0, x1, y1] of [
      [15, -12, 24, 4],
      [24, -14, 33, 2.6],
      [33, 2, 38, -16],
    ])
      wing.add(strand(side * x0, y0, side * x1, y1, 1.8, 1.1, m.trim));
    // Hooks as long as a fighter hang from the ends and lean in over the bow.
    for (const [x, y, reach, bend, w] of [
      [38.6, -17, 22, 9, 2.6],
      [37.6, 4, 24, 13, 2.8],
      [25.6, 6, 19, 9.6, 2.2],
    ]) {
      const hook = mirrorRings(
        [
          [x, y, 1.6, w, 2],
          [x + 3.4, y + reach * 0.36, 1.6, w * 0.92, 1.9],
          [x + 1.2, y + reach * 0.74, 1.2, w * 0.68, 1.5],
          [x - bend * 0.55, y + reach * 0.98, 0.8, w * 0.42, 1],
          [x - bend, y + reach * 0.86, 0.4, 0.12, 0.2],
        ],
        side
      );
      wing.add(loft(hook, m.coat, { power: 2.3, steps: 34, around: 18 }));
      wing.add(...shells(hook, [0.02, 0.2], [m.trim], { lift: 0.4, power: 2.6 }));
      const tip = hook[3];
      wing.add(ellipsoid(tip[0], tip[1] - 0.6, 2, 0.8, 0.8, 0.6, m.hot));
    }
    // Reels of glowing line. It never runs out.
    for (const [x, y, r] of [
      [20.4, -14.4, 4.4],
      [31.6, 3.4, 3.5],
    ]) {
      wing.add(
        cylZ(side * x, y, 3.6, r * 1.1, 1.6, m.dark, 32),
        cylZ(side * x, y, 4.8, r * 0.34, 2.4, m.trim, 16),
        ringZ(side * x, y, 5, r * 1.02, 0.5, m.trim)
      );
      for (let k = 0; k < 4; k++)
        wing.add(ringZ(side * x, y, 4.7, r * (0.45 + k * 0.14), 0.16, k % 2 ? m.ember : m.glow));
    }
    // Tanks along the outer boom, not all of them empty.
    for (let i = 0; i < 4; i++)
      wing.add(
        ellipsoid(side * (16.4 + i * 4.6), -5.2 + i * 0.2, 2, 1.9, 3.3, 2, m.shell),
        ellipsoid(side * (16.4 + i * 4.6), -5.2 + i * 0.2, 3.5, 1, 2.2, 0.8, i % 3 === 1 ? m.glow : m.ember)
      );
    wing.add(
      side > 0
        ? turbine(m, 31.4, -18, 4.6, 4.6)
        : battery(m, -31.4, -17, 4.6, 4.6, { barrels: 2, length: 13, angle: 0.03 })
    );
    wing.add(drive(m, side * 17.6, -21.4, 0.4, 2.4, 5.4), drive(m, side * 25.6, -24.6, 0.2, 2.1, 5));
  }
  ship.rotation.z = Math.PI;
  return ship as THREE.Object3D;
}
