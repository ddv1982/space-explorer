import { box, ellipsoid, podY, slab } from './kit';
import { cylZ, ringZ, sided, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A furnace ship. Scythe wings of overlapping blades sweep forward around an open crucible. */
export function buildPyreHerald() {
  const m = capitalMaterials({
    shell: '#4b4c5c',
    coat: '#a81f2a',
    trim: '#a08470',
    glow: '#ff5a1c',
    hot: '#ffe0a0',
    ports: '#ffb257',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const spine: Ring[] = [
    [0, -25, 0, 3.6, 2.2],
    [0, -20, 0.6, 7, 3.8],
    [0, -12, 1, 8.6, 5],
    [0, -3, 1, 8.2, 5],
    [0, 6, 0.8, 8.8, 4.4],
    [0, 13, 0.4, 7, 3.6],
    [0, 18, 0, 4.4, 2.6],
  ];
  core.add(loft(spine, m.deep, { power: 3 }));
  // Lamellar back armour, darker over the drive, lacquered towards the bridge.
  core.add(...shells(spine, [0.05, 0.17, 0.29, 0.41, 0.52], [m.shell, m.coat], { lift: 0.55, power: 3.2 }));
  // The crucible: ribs over a white-hot core.
  core.add(
    cylZ(0, 4.5, 4.4, 6.7, 2.4, m.dark, 40),
    ringZ(0, 4.5, 5.6, 6.7, 0.75, m.trim),
    ringZ(0, 4.5, 5.9, 5.5, 0.24, m.glow),
    ellipsoid(0, 4.5, 4.9, 4.9, 4.9, 1.1, m.ember),
    ellipsoid(0, 4.5, 5.5, 2.7, 2.7, 1, m.hot)
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rib = box(Math.cos(a) * 5.2, 4.5 + Math.sin(a) * 5.2, 6.3, 3.4, 0.95, 0.8, i % 2 ? m.trim : m.shell);
    rib.rotation.z = a;
    core.add(rib);
  }
  for (const side of [1, -1]) {
    // Jaws carry the bow guns past the crucible.
    const jaw = mirrorRings(
      [
        [5.4, 2, 1.4, 2.6, 3.1],
        [7.6, 9, 1.8, 3, 3.3],
        [6.8, 16.5, 1.5, 2.6, 2.8],
        [4.4, 22.5, 1, 1.8, 2],
        [1.7, 28, 0.4, 0.5, 0.8],
      ],
      side
    );
    core.add(loft(jaw, m.shell, { power: 2.8 }));
    core.add(...shells(jaw, [0.08, 0.36, 0.62, 0.9], [m.coat, m.shell], { lift: 0.42, power: 3 }));
    core.add(strand(side * 4.4, 15, side * 2.2, 23.4, 2.7, 0.5, m.glow));
    core.add(podY(side * 3.1, 17, 3.4, 0.62, 10, m.trim), ellipsoid(side * 3.1, 22.1, 3.4, 0.42, 0.3, 0.42, m.hot));
    // Heat exchangers beside the spine.
    for (let i = 0; i < 6; i++) {
      core.add(box(side * 5.7, -17.4 + i * 2.1, 4.9, 3, 1.15, 0.9, i % 3 ? m.trim : m.dark));
      core.add(box(side * 7.4, -17.4 + i * 2.1, 4.3, 0.7, 0.6, 0.5, m.glow));
    }
    core.add(drive(m, side * 3.6, -25.4, 0.6, 2.5, 5));
    // Armoured shoulders stay with the core, so the ship keeps its bulk without its wings.
    const shoulder = mirrorRings(
      [
        [4, -9, 0.6, 7.4, 4.2],
        [10, -8.6, 1.1, 7.6, 4.4],
        [16.4, -7.4, 1, 6.4, 3.9],
        [18.6, -6.6, 0.9, 5, 3.2],
      ],
      side
    );
    core.add(loft(shoulder, m.deep, { power: 3.4, steps: 16 }));
    core.add(...shells(shoulder, [0.2, 0.52, 0.86], [m.coat, m.shell], { lift: 0.45, power: 3.4 }));
    core.add(stump(m, side, 17.6, -6.8, 0.6, 9.6, 6.4));
    const horn = mirrorRings(
      [
        [11, -13, 0.6, 3, 1.5],
        [13.4, -20, 0.4, 2.7, 1.2],
        [17.4, -29, 0, 0.2, 0.3],
      ],
      side
    );
    core.add(
      loft(horn, m.coat, { power: 2.2, steps: 16 }),
      strand(side * 11.8, -16, side * 14.6, -23.4, 1.9, 0.4, m.ember)
    );
    core.add(battery(m, side * 11.6, -6.4, 5.4, 2.7, { barrels: 2, length: 7.6 }));
    core.add(
      conduit(
        [
          [side * 2, -8, 6.2],
          [side * 5, -5, 6.4],
          [side * 6.8, -0.5, 5.6],
        ],
        0.42,
        m.trim
      )
    );
  }
  // Bridge fin with a lit slit.
  const fin: Ring[] = [
    [0, -21, 5, 1.1, 1.6],
    [0, -14, 6.6, 2.1, 2.4],
    [0, -7, 6.8, 2.3, 1.9],
    [0, -3.4, 6, 0.8, 0.8],
  ];
  core.add(loft(fin, m.coat, { power: 2.6 }), loft(fin, m.trim, { from: 0.28, to: 0.44, lift: 0.28, steps: 8 }));
  core.add(box(0, -5.2, 8.35, 2.6, 0.5, 0.4, m.hot), drive(m, 0, -26.4, 0.4, 3.1, 6));

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    const arm = mirrorRings(
      [
        [16.5, -7, 0.8, 5.4, 3.3],
        [24, -5, 0.8, 5.2, 3.3],
        [33, 1, 0.5, 4.2, 2.6],
        [39, 9.5, 0.2, 2.9, 1.9],
        [40.5, 18, 0, 1.6, 1.2],
        [37.5, 26, -0.2, 0.25, 0.4],
      ],
      side
    );
    // Trailing blades fan out behind the arm.
    for (let i = 1; i < 6; i++) {
      const u = i / 5;
      const x = 13 + u * 24;
      const y = -8 + u * u * 11;
      const length = 17 - u * 6;
      const lean = 0.12 + u * 0.98;
      const blade = mirrorRings(
        [
          [x, y + 2, -0.9 + i * 0.12, 2.9, 1.1],
          [x + Math.sin(lean) * length * 0.45, y - Math.cos(lean) * length * 0.45, -1.1 + i * 0.12, 2.6, 0.9],
          [x + Math.sin(lean + 0.16) * length, y - Math.cos(lean + 0.16) * length, -1.3 + i * 0.12, 0.2, 0.25],
        ],
        side
      );
      wing.add(loft(blade, i % 2 ? m.coat : m.shell, { power: 2.2, steps: 16 }));
      wing.add(
        strand(
          side * (x + Math.sin(lean) * 3.4),
          y - Math.cos(lean) * 3.4,
          side * (x + Math.sin(lean) * length * 0.62),
          y - Math.cos(lean) * length * 0.62,
          0.42 + i * 0.12,
          0.36,
          m.ember
        )
      );
    }
    wing.add(loft(arm, m.deep, { power: 2.8, steps: 44 }));
    wing.add(...shells(arm, [0.02, 0.2, 0.4, 0.58, 0.76, 0.95], [m.shell, m.coat], { lift: 0.5, power: 3 }));
    // A molten seam runs along the leading edge into the hook.
    wing.add(
      conduit(
        [
          [side * 21, 0, 3.4],
          [side * 29.5, 4.4, 2.6],
          [side * 35, 11, 1.8],
          [side * 37.4, 19, 1],
          [side * 37, 24, -0.4],
        ],
        0.34,
        m.glow
      )
    );
    // Main battery, its magazine and a lit loading bay.
    wing.add(
      slab(
        sided(side, [
          [16.5, -13],
          [28, -11.6],
          [30.4, -3],
          [26.4, 4],
          [18, 2.4],
          [15.4, -4],
        ]),
        1.8,
        0.6,
        m.shell,
        3.2
      ),
      battery(m, side * 32.6, 3, 3.2, 2.1, { barrels: side < 0 ? 2 : 1, length: 6.4, angle: side * -0.2 })
    );
    wing.add(
      side > 0
        ? turbine(m, 22.8, -3.8, 5.4, 6)
        : battery(m, -22.6, -2.4, 6, 5.2, { barrels: 2, length: 13, angle: 0.04 })
    );
    for (let i = 0; i < 4; i++)
      wing.add(box(side * (18.4 + i * 2.7), -10.4, 5.9, 1.7, 1.9, 0.5, i % 2 ? m.dark : side > 0 ? m.thrust : m.ember));
    wing.add(drive(m, side * 24.4, -12.8, 0.4, 2.8, 6), drive(m, side * 29.6, -10.6, 0.2, 2.1, 5));
  }
  ship.rotation.z = Math.PI;
  return ship;
}
