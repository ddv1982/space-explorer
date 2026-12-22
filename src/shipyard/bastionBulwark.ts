import { box, ellipsoid, slab } from './kit';
import { cylZ, ringZ, sided, strand, type Pt } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A walking gatehouse. Two tower shields made of other ships' armour hang from a keep with an open furnace. */
export function buildBastionBulwark() {
  const m = capitalMaterials({
    shell: '#5a6180',
    coat: '#6a35d8',
    trim: '#dfe3ee',
    glow: '#4fe0ff',
    hot: '#eafcff',
    ports: '#a8f0ff',
  });
  // Plates cut from the fleet that died here keep their old colours.
  const salvage = capitalMaterials({
    shell: '#2d7f9c',
    coat: '#e07a28',
    trim: '#c9b48c',
    glow: '#ffb050',
    hot: '#fff0c8',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const keep: Ring[] = [
    [0, -26, 0, 9, 2.8],
    [0, -20, 0.6, 13, 4.4],
    [0, -10, 1, 15, 5.4],
    [0, 2, 1, 14, 5.4],
    [0, 12, 0.6, 11.4, 4.6],
    [0, 17, 0.2, 7, 3],
  ];
  core.add(loft(keep, m.deep, { power: 5 }));
  core.add(...shells(keep, [0.03, 0.16, 0.29, 0.42], [m.coat, m.shell], { lift: 0.6, power: 5 }));
  // The gate: a square frame with the reactor behind a portcullis.
  core.add(
    cylZ(0, 2, 5.6, 7.6, 1.6, m.dark, 8),
    ringZ(0, 2, 6.8, 6.6, 0.42, m.glow),
    ellipsoid(0, 2, 6, 5.4, 5.4, 1, m.ember),
    ellipsoid(0, 2, 6.6, 3, 3, 1, m.hot)
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const stone = box(Math.cos(a) * 7.9, 2 + Math.sin(a) * 7.9, 6.9, 2.4, 5.6, 2, i % 2 ? m.trim : m.coat);
    stone.rotation.z = a;
    core.add(stone);
  }
  for (const x of [-3, 0, 3]) core.add(box(x, 2, 7.6, 0.6, 11, 0.6, m.dark));
  for (const y of [-1.4, 5.4]) core.add(box(0, y, 7.8, 11, 0.6, 0.6, m.dark));
  // A stepped tower stands over the drives.
  for (let i = 0; i < 3; i++) {
    const w = 11 - i * 3;
    core.add(box(0, -15.6 - i * 0.6, 6.4 + i * 1.7, w, w * 0.72, 1.8, i % 2 ? m.coat : m.shell));
    core.add(box(0, -15.4 - i * 0.6 + w * 0.36, 6.5 + i * 1.7, w * 0.72, 0.5, 0.6, m.glow));
  }
  core.add(ellipsoid(0, -17, 11.4, 1.2, 1.2, 0.8, m.hot));
  for (const x of [-7.4, 0, 7.4]) core.add(drive(m, x, -26.4, 0.2, x ? 2.6 : 3, 5));

  for (const side of [1, -1]) {
    // Rams on either side of the gate.
    const ram = mirrorRings(
      [
        [9.4, 4, 1.6, 3.6, 3.6],
        [10.6, 13, 1.8, 3.8, 3.6],
        [8.6, 20, 1.2, 3, 3],
        [5.4, 26, 0.6, 1.2, 1.4],
      ],
      side
    );
    core.add(loft(ram, m.shell, { power: 4 }));
    core.add(...shells(ram, [0.1, 0.45, 0.78], [m.coat, m.trim], { lift: 0.45, power: 4 }));
    core.add(strand(side * 9.8, 9, side * 7.2, 21, 5.2, 0.5, m.glow));
    core.add(battery(m, side * 11.8, -8.6, 6.2, 2.8, { barrels: 2, length: 7.6 }));
    core.add(stump(m, side, 14, -3, 0.8, 14, 7.6));
    for (let i = 0; i < 4; i++) core.add(box(side * 13.6, -20 + i * 2.2, 3.8, 2.4, 1.2, 0.9, i % 2 ? m.trim : m.dark));
    core.add(
      conduit(
        [
          [side * 5, -10, 7],
          [side * 9, -4, 7.2],
          [side * 7.4, -1.6, 7],
        ],
        0.44,
        m.trim
      )
    );
  }

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    const arm: Ring[] = mirrorRings(
      [
        [13, -4, 0.8, 7.6, 3.8],
        [21, -4, 1, 8, 4],
        [30, -3, 0.6, 7, 3.4],
      ],
      side
    );
    wing.add(loft(arm, m.deep, { power: 4 }), ...shells(arm, [0.1, 0.6], [m.shell], { lift: 0.5, power: 4 }));
    // The tower shield, straight-edged and taller than the ship.
    const shield: Pt[] = [
      [27, -22],
      [37, -20],
      [43, -10],
      [44, 8],
      [40, 22],
      [31, 30],
      [24, 27],
      [26, 14],
      [27.4, 0],
    ];
    wing.add(slab(sided(side, shield), 3.6, 0.6, m.shell, -0.6));
    // Mismatched plates: some its own, some welded on.
    const plate = (points: Pt[], skin: typeof m.shell, z = 3.2) =>
      wing.add(slab(sided(side, points), 1.2, 0.35, skin, z));
    plate(
      [
        [28.4, -20.4],
        [36.4, -18.8],
        [40.4, -11.8],
        [29, -11.8],
      ],
      m.coat
    );
    plate(
      [
        [29.2, -10.8],
        [40.9, -10.8],
        [42.6, -3],
        [42.7, 1.6],
        [29.2, 1.6],
      ],
      side > 0 ? salvage.shell : m.coat,
      3.5
    );
    plate(
      [
        [29, 2.6],
        [42.6, 2.6],
        [42.5, 7.6],
        [40.6, 13.6],
        [28, 13.6],
      ],
      side > 0 ? m.coat : salvage.coat
    );
    plate(
      [
        [27.8, 14.6],
        [40.2, 14.6],
        [38.8, 21],
        [31, 28.2],
        [25.6, 25.8],
      ],
      side > 0 ? salvage.coat : m.coat,
      3.4
    );
    for (const [x, y] of [
      [30.4, -9.4],
      [40.4, -9.4],
      [30.4, 0.4],
      [41.4, 0.4],
      [29.6, 12.4],
      [39.4, 12.4],
    ])
      wing.add(cylZ(side * x, y, 4.9, 0.6, 0.6, m.trim, 10));
    wing.add(
      strand(side * 43.4, -8, side * 43.9, 8, 3, 0.7, m.glow),
      strand(side * 43.6, 9.4, side * 39.6, 21.6, 3, 0.7, m.glow)
    );
    // Battlements along the leading edge.
    for (let i = 0; i < 4; i++) {
      const u = i / 3;
      const tooth = box(side * (25.4 + u * 12.6), 28.4 - u * u * 7 + (i === 0 ? -1 : 0), 1.2, 2.8, 3, 3.2, m.trim);
      tooth.rotation.z = side * (0.36 - u * 0.95);
      wing.add(tooth);
    }
    wing.add(side > 0 ? turbine(m, 21.4, -4, 5.4, 6.4) : battery(m, -21.4, -4, 5.6, 5.8, { barrels: 3, length: 15 }));
    wing.add(battery(m, side * 35.4, 8, 4.8, 2.6, { barrels: 2, length: 7.4, angle: side * 0.08 }));
    wing.add(drive(m, side * 20, -13.6, 0.4, 2.6, 5.6), drive(m, side * 26, -13.2, 0.4, 2.2, 5));
  }
  ship.rotation.z = Math.PI;
  return ship;
}
