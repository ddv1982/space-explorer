import { box, ellipsoid, slab } from './kit';
import { cylZ, ringZ, sided, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A cathedral that launches fighters: a lit nave between two long flight decks, held by flying buttresses. */
export function buildUmbralArk() {
  const m = capitalMaterials({
    shell: '#3a4468',
    coat: '#cfc6b4',
    trim: '#b98f4e',
    glow: '#ffb84a',
    hot: '#fff0c8',
    ports: '#ffca70',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const nave: Ring[] = [
    [0, -29, 0, 5, 3],
    [0, -22, 0.6, 8, 4.4],
    [0, -8, 1.2, 8.8, 5.4],
    [0, 8, 1.2, 8, 5],
    [0, 19, 0.8, 5.6, 3.8],
    [0, 26, 0.4, 3, 2.4],
    [0, 31, 0, 0.6, 0.6],
  ];
  core.add(loft(nave, m.deep, { power: 4.2, steps: 44 }));
  core.add(...shells(nave, [0.03, 0.16, 0.29], [m.shell, m.coat], { lift: 0.5, power: 4.2 }));
  core.add(...shells(nave, [0.68, 0.82, 0.98], [m.shell, m.coat], { lift: 0.5, power: 4 }));
  // A pitched roof runs the length of the nave, with a lit clerestory on both sides.
  const roof: Ring[] = [
    [0, -20, 6, 3.2, 1.8],
    [0, -9, 6.8, 3.8, 2.4],
    [0, 12, 6.4, 3.4, 2.2],
    [0, 21, 4.8, 1.8, 1.4],
  ];
  core.add(loft(roof, m.shell, { power: 1.5, steps: 34 }));
  core.add(strand(0, -18, 0, 20, 8.9, 0.5, m.trim));
  // The great lamp hangs where nave and transept cross.
  core.add(
    cylZ(0, 2, 7.4, 6.2, 2.4, m.shell, 8),
    ringZ(0, 2, 8.8, 5.7, 0.6, m.coat),
    ringZ(0, 2, 9, 4.4, 0.3, m.glow),
    ellipsoid(0, 2, 8.8, 3.8, 3.8, 1.2, m.ember),
    ellipsoid(0, 2, 9.4, 2, 2, 1, m.hot)
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    core.add(
      loft(
        [
          [Math.cos(a) * 6.2, 2 + Math.sin(a) * 6.2, 8.6, 0.9, 0.9],
          [Math.cos(a) * 7.8, 2 + Math.sin(a) * 7.8, 8.8, 0.15, 0.3],
        ],
        m.coat,
        { power: 2, steps: 5 }
      )
    );
  }
  for (const side of [1, -1]) {
    for (let i = 0; i < 9; i++) {
      const y = -17 + i * 4;
      if (Math.abs(y - 2) < 5) continue;
      core.add(box(side * 4.9, y, 6, 1, 2.2, 1, m.glow), box(side * 5.6, y + 1.9, 6, 2, 0.7, 1.8, m.coat));
    }
    const aisle = mirrorRings(
      [
        [9, -22, 0.6, 2.6, 2.6],
        [12.6, -13, 1, 3.4, 3.2],
        [13.4, 0, 1, 3.4, 3.2],
        [11.8, 12, 0.6, 2.6, 2.6],
        [8.2, 21, 0.2, 0.8, 1.2],
      ],
      side
    );
    core.add(loft(aisle, m.shell, { power: 4 }));
    core.add(...shells(aisle, [0.06, 0.34, 0.66], [m.coat, m.shell], { lift: 0.4, power: 4 }));
    core.add(stump(m, side, 15.4, -2, 0.6, 14, 5.6));
    core.add(drive(m, side * 6, -27, 0.4, 2.4, 5.4));
    core.add(battery(m, side * 12.6, 7.6, 4.4, 2, { barrels: 2, length: 7 }));
  }
  core.add(drive(m, 0, -29, 0.6, 3, 5.6));

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // Buttresses reach across open sky, so the ground shows between nave and deck.
    for (const y of [-14, -4, 6, 15]) {
      const arch = mirrorRings(
        [
          [14.6, y - 1.2, 2.2, 1.7, 1.5],
          [20, y + 1, 4, 1.2, 1.2],
          [26, y, 2, 1.8, 1.6],
        ],
        side
      );
      wing.add(loft(arch, m.coat, { power: 3, steps: 14 }));
      wing.add(ellipsoid(side * 20, y + 1, 5.3, 0.6, 0.6, 0.5, m.hot));
    }
    const deck: Ring[] = mirrorRings(
      [
        [33, -28, -0.6, 4.6, 2.4],
        [33.4, -20, 0, 8.4, 3.2],
        [33.6, 0, 0.2, 9.2, 3.4],
        [33, 18, 0, 8, 3],
        [31.6, 27, -0.6, 4.6, 2],
        [31, 31, -1, 2.2, 1],
      ],
      side
    );
    wing.add(loft(deck, m.deep, { power: 6, steps: 40 }));
    wing.add(...shells(deck, [0.03, 0.2], [m.coat], { lift: 0.5, power: 6 }));
    // The runway: dark, edged in lamps, with a hangar mouth glowing at its root.
    wing.add(
      slab(
        sided(side, [
          [28.4, -15],
          [38.6, -15],
          [37.6, 22],
          [34, 29],
          [29.4, 29],
          [28.4, 22],
        ]),
        0.6,
        0.12,
        m.dark,
        3.4
      )
    );
    for (let i = 0; i < 13; i++) {
      const y = -13.4 + i * 3.1;
      wing.add(
        ellipsoid(side * 28.6, y, 4.3, 0.42, 0.5, 0.4, m.hot),
        ellipsoid(side * (38.4 - i * 0.05), y, 4.3, 0.42, 0.5, 0.4, m.hot)
      );
      if (i % 2) wing.add(box(side * 33.4, y, 4.1, 0.55, 1.9, 0.2, m.coat));
    }
    wing.add(
      box(side * 33.4, -16.4, 4.6, 11.4, 3, 3, m.shell),
      box(side * 33.4, -14.7, 4.6, 9, 0.5, 1.5, m.glow),
      box(side * 33.4, -17.4, 6.4, 7, 0.7, 0.6, m.trim)
    );
    // Fighters wait on the deck, wings folded.
    for (const [x, y] of [
      [31, -8],
      [36, -3.4],
      [31, 2.8],
    ]) {
      wing.add(
        loft(
          [
            [side * x, y - 1.7, 4.5, 1.2, 0.4],
            [side * x, y, 4.7, 0.9, 0.6],
            [side * x, y + 2.2, 4.5, 0.1, 0.2],
          ],
          m.coat,
          { power: 2, steps: 8, around: 12 }
        ),
        ellipsoid(side * x, y - 1.9, 4.6, 0.5, 0.35, 0.35, m.thrust)
      );
    }
    // Gun galleries and lit windows line the outer wall.
    for (let i = 0; i < 9; i++) wing.add(box(side * 42.4, -16 + i * 4.2, 1.4, 0.5, 1.6, 1.2, i % 3 ? m.glow : m.dark));
    wing.add(
      side > 0 ? turbine(m, 34, -22, 3.4, 4.4) : battery(m, -34, -21.6, 5.6, 4, { barrels: 3, length: 11, angle: 0.02 })
    );
    wing.add(battery(m, side * 40.4, 20, 3, 1.7, { barrels: 1, length: 6 }));
    wing.add(
      conduit(
        [
          [side * 15, -18, 2.4],
          [side * 21, -20, 3],
          [side * 27, -19, 2.4],
        ],
        0.7,
        m.trim
      )
    );
    wing.add(drive(m, side * 30.6, -28, 0, 2.3, 5), drive(m, side * 36, -28, 0, 2.3, 5));
  }
  ship.rotation.z = Math.PI;
  return ship;
}
