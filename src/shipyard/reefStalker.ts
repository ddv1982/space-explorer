import { box, ellipsoid } from './kit';
import { cylZ, ringZ, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A mantis among crystals: a banded tail, two lamp eyes and a pair of folded killing arms. */
export function buildReefStalker() {
  const m = capitalMaterials({
    shell: '#4c4668',
    coat: '#ffa21f',
    trim: '#c9b8d8',
    glow: '#ff4fc8',
    hot: '#ffe2f6',
    ports: '#ff9ade',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  // A segmented tail narrows to the drive. Every other plate is black.
  const tail: Ring[] = [
    [0, -29, 0, 2, 1.6],
    [0, -24, 0.4, 5, 2.6],
    [0, -15, 1, 7.4, 3.8],
    [0, -6, 1.4, 8.4, 4.6],
    [0, 3, 1.4, 8, 4.6],
  ];
  core.add(loft(tail, m.deep, { power: 2.4 }));
  core.add(...shells(tail, [0.04, 0.17, 0.3, 0.43, 0.56, 0.69], [m.coat, m.shell], { lift: 0.6, power: 2.5 }));
  // The thorax holds the heart between two raised shoulders.
  const chest: Ring[] = [
    [0, -3, 2, 8.6, 4.2],
    [0, 4, 2.4, 11.4, 4.4],
    [0, 11, 2, 9.4, 4],
    [0, 16, 1.2, 5.6, 3],
  ];
  core.add(loft(chest, m.shell, { power: 2.6 }));
  core.add(
    cylZ(0, 5, 6, 5.4, 2, m.dark, 40),
    ringZ(0, 5, 7, 5.4, 0.7, m.trim),
    ringZ(0, 5, 7.3, 4.3, 0.3, m.glow),
    ellipsoid(0, 5, 6.7, 3.8, 3.8, 1, m.ember),
    ellipsoid(0, 5, 7.2, 2.1, 2.1, 0.9, m.hot)
  );
  // A narrow wedge of a head, all eyes.
  const head: Ring[] = [
    [0, 14, 1.4, 4, 2.6],
    [0, 19, 1.8, 7.2, 3],
    [0, 23, 1.4, 5, 2.4],
    [0, 28.5, 0.6, 0.8, 0.8],
  ];
  core.add(loft(head, m.coat, { power: 2.3 }), loft(head, m.shell, { from: 0.62, to: 1, lift: 0.3, power: 2.3 }));
  for (const side of [1, -1]) {
    core.add(
      ellipsoid(side * 6.6, 20, 3.4, 3, 3.8, 2.2, m.dark),
      ellipsoid(side * 6.9, 20.4, 4.6, 2.2, 2.9, 1.4, m.glow),
      ellipsoid(side * 7, 20.9, 5.5, 0.9, 1.4, 0.7, m.hot)
    );
    // Feelers sweep back over the shoulders.
    core.add(
      conduit(
        [
          [side * 2.4, 24, 3],
          [side * 9, 29, 3.4],
          [side * 17, 25, 3.2],
          [side * 24, 14, 2.4],
        ],
        0.32,
        m.trim
      )
    );
    const mandible = mirrorRings(
      [
        [2.6, 24, 0.6, 1.3, 1.3],
        [4.4, 28, 0.4, 1.1, 1],
        [2.2, 31, 0, 0.2, 0.3],
      ],
      side
    );
    core.add(loft(mandible, m.trim, { power: 2.2 }));
    const shoulder = mirrorRings(
      [
        [5, 3, 1.8, 7, 4],
        [11, 1.6, 2.2, 6.6, 4.2],
        [17.4, 0, 1.8, 4.8, 3.4],
      ],
      side
    );
    core.add(loft(shoulder, m.deep, { power: 2.8 }));
    core.add(...shells(shoulder, [0.14, 0.46, 0.8], [m.coat, m.shell], { lift: 0.45, power: 2.8 }));
    core.add(stump(m, side, 16.6, -0.4, 1, 8, 5.4));
    // Swimmerets along the tail hold it steady.
    for (let i = 0; i < 5; i++) {
      const y = -7 - i * 4;
      const reach = 8.6 - i * 0.9;
      const fin = mirrorRings(
        [
          [5.6 - i * 0.7, y + 1, 0, 1.6, 0.8],
          [5.6 - i * 0.7 + reach * 0.6, y - 2.2, -0.4, 1.4, 0.6],
          [5.6 - i * 0.7 + reach, y - 6, -0.8, 0.2, 0.2],
        ],
        side
      );
      core.add(loft(fin, i % 2 ? m.coat : m.shell, { power: 2.2, steps: 14 }));
    }
    core.add(drive(m, side * 3.4, -25.6, 0.4, 1.9, 4.4));
  }
  for (let i = 0; i < 5; i++) core.add(ellipsoid(0, -21 + i * 4.4, 5 + i * 0.35, 0.8, 1.3, 0.5, m.glow));
  core.add(drive(m, 0, -28, 0.3, 2.3, 5));

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // Upper arm goes out and back, the forearm folds forward past the head.
    const upper = mirrorRings(
      [
        [16, 0, 1.4, 4.6, 3.2],
        [24, -4.4, 1.6, 5.4, 3.6],
        [32, -8, 1.2, 4.6, 3],
        [37.4, -9, 0.8, 3.2, 2.4],
      ],
      side
    );
    wing.add(loft(upper, m.deep, { power: 2.6, steps: 30 }));
    wing.add(...shells(upper, [0.06, 0.34, 0.66], [m.coat, m.shell], { lift: 0.5, power: 2.8 }));
    const fore = mirrorRings(
      [
        [38, -12, 1.4, 2.6, 2.2],
        [40.4, -4, 1.8, 4, 2.8],
        [39.4, 6, 1.6, 4.4, 2.8],
        [35.4, 17, 1, 3.2, 2.2],
        [29, 26, 0.4, 1.6, 1.3],
        [22.4, 30.6, 0, 0.2, 0.3],
      ],
      side
    );
    wing.add(loft(fore, m.shell, { power: 2.5, steps: 44 }));
    wing.add(...shells(fore, [0.02, 0.22, 0.44, 0.66], [m.coat, m.shell], { lift: 0.55, power: 2.6 }));
    // Spines line the inside of the blade.
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const x = 36.4 - u * u * 6.8;
      const y = 0.5 + u * 23;
      const spine = mirrorRings(
        [
          [x, y, 1.2, 1.1, 0.9],
          [x - 4.6 + u * 1.6, y + 2.6, 0.8, 0.15, 0.15],
        ],
        side
      );
      wing.add(loft(spine, m.trim, { power: 2, steps: 6 }));
    }
    wing.add(
      conduit(
        [
          [side * 40.8, -6, 4.8],
          [side * 41, 5, 4.6],
          [side * 37, 17, 3.4],
          [side * 30, 26, 1.8],
        ],
        0.36,
        m.glow
      )
    );
    // Fins behind the arm fan like a tail in a current.
    for (let i = 0; i < 4; i++) {
      const x = 20 + i * 5;
      const lean = 0.1 + i * 0.24;
      const length = 17 - i * 2.2;
      const fin = mirrorRings(
        [
          [x, -5 - i * 1.2, 0, 2.8, 0.9],
          [x + Math.sin(lean) * length * 0.5, -5 - i * 1.2 - Math.cos(lean) * length * 0.5, -0.4, 2.3, 0.7],
          [x + Math.sin(lean) * length, -5 - i * 1.2 - Math.cos(lean) * length, -0.8, 0.2, 0.2],
        ],
        side
      );
      wing.add(loft(fin, i % 2 ? m.shell : m.coat, { power: 2.1, steps: 16 }));
      wing.add(
        strand(
          side * (x + Math.sin(lean) * 4),
          -5 - i * 1.2 - Math.cos(lean) * 4,
          side * (x + Math.sin(lean) * length * 0.72),
          -5 - i * 1.2 - Math.cos(lean) * length * 0.72,
          0.9,
          0.34,
          m.ember
        )
      );
    }
    wing.add(
      side > 0 ? turbine(m, 25, -4.4, 5, 5.6) : battery(m, -25, -3.4, 5.4, 4.8, { barrels: 2, length: 14, angle: 0.03 })
    );
    wing.add(battery(m, side * 38.6, -1, 4.4, 1.9, { barrels: 1, length: 6, angle: side * 0.1 }));
    for (let i = 0; i < 3; i++) wing.add(box(side * (18 + i * 1.9), 2.6 - i * 0.7, 5, 1, 1.5, 0.5, m.glow));
    wing.add(drive(m, side * 30.4, -13, 0.4, 2.3, 5.4), drive(m, side * 24.6, -12, 0.4, 2, 5));
  }
  ship.rotation.z = Math.PI;
  return ship;
}
