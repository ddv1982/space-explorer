import { box, ellipsoid } from './kit';
import { bandY, cylZ, ringZ, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine, type CapitalMaterials } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A sounding pipe: foot, cut mouth, and a long barrel that ends in a lit throat. */
function pipe(
  m: CapitalMaterials,
  x: number,
  y: number,
  z: number,
  lean: number,
  length: number,
  r: number,
  pale: boolean
) {
  const [s, c] = [Math.sin(lean), Math.cos(lean)];
  const at = (d: number, w: number): Ring => [x + s * d, y + c * d, z, w, w];
  const body = [
    at(0, r * 0.35),
    at(length * 0.12, r),
    at(length * 0.55, r * 1.02),
    at(length * 0.97, r * 0.94),
    at(length, r * 0.9),
  ];
  return [
    loft(body, pale ? m.coat : m.trim, { power: 2, steps: 22, around: 18 }),
    ...shells(body, [0.36, 0.44], [m.dark], { lift: 0.18, power: 2, around: 18 }),
    ellipsoid(x + s * length * 0.2, y + c * length * 0.2, z + r * 0.85, r * 0.5, r * 0.62, r * 0.3, m.glow),
    ellipsoid(x + s * length, y + c * length, z, r * 0.62, r * 0.5, r * 0.62, m.hot),
  ];
}

/** A flying organ. Two ranks of pipes stand open like wings around a rose window. */
export function buildChoirRegent() {
  const m = capitalMaterials({
    shell: '#4a3a78',
    coat: '#ece2ff',
    trim: '#a98be0',
    glow: '#b26bff',
    hot: '#f4e6ff',
    ports: '#d9b8ff',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const nave: Ring[] = [
    [0, -28, 0, 3.6, 2.4],
    [0, -21, 0.6, 7.2, 4],
    [0, -10, 1, 9.4, 4.8],
    [0, 2, 1.2, 10.6, 5],
    [0, 12, 1, 8, 4.4],
    [0, 21, 0.6, 4.4, 3],
    [0, 30.5, 0, 0.5, 0.6],
  ];
  core.add(loft(nave, m.deep, { power: 2.7, steps: 44 }));
  core.add(...shells(nave, [0.02, 0.14, 0.27, 0.4], [m.shell, m.coat], { lift: 0.6, power: 2.9 }));
  core.add(...shells(nave, [0.72, 0.84, 0.97], [m.coat, m.shell], { lift: 0.55, power: 2.6 }));

  // The rose window: petals of dark stone around the light that sings.
  core.add(
    cylZ(0, 1, 5.4, 8.6, 2, m.shell, 48),
    ringZ(0, 1, 6.5, 8.3, 0.75, m.coat),
    cylZ(0, 1, 6.2, 7.4, 1, m.ember, 48),
    ringZ(0, 1, 7, 4.3, 0.45, m.trim),
    ellipsoid(0, 1, 7, 2.6, 2.6, 1.3, m.hot)
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const mullion = box(Math.cos(a) * 6, 1 + Math.sin(a) * 6, 6.9, 3, 0.55, 0.7, m.trim);
    mullion.rotation.z = a;
    core.add(mullion, ringZ(Math.cos(a + 0.26) * 6.5, 1 + Math.sin(a + 0.26) * 6.5, 7, 0.9, 0.2, m.coat));
  }
  // A crown of short pipes sounds forward over the bow.
  for (let i = -3; i <= 3; i++)
    core.add(
      ...pipe(
        m,
        i * 1.9,
        9.6 - Math.abs(i) * 0.7,
        5 - Math.abs(i) * 0.5,
        i * 0.05,
        12.5 - Math.abs(i) * 2,
        0.86,
        i % 2 === 0
      )
    );

  for (const side of [1, -1]) {
    // Choir stalls step down from the nave to the wings.
    const stall = mirrorRings(
      [
        [6, -16, 1.6, 2.6, 2.8],
        [12, -11, 1.8, 3.4, 3.2],
        [15.4, -1, 1.8, 3.6, 3.4],
        [14.2, 9, 1.4, 2.8, 2.8],
        [9.6, 17, 0.8, 1, 1.4],
      ],
      side
    );
    core.add(loft(stall, m.shell, { power: 3 }));
    core.add(...shells(stall, [0.05, 0.28, 0.52, 0.76], [m.coat, m.shell], { lift: 0.4, power: 3 }));
    core.add(stump(m, side, 16.6, -3, 1, 10, 5.4));
    core.add(drive(m, side * 5, -26, 0.4, 2.1, 5));
    core.add(battery(m, side * 13.8, 5.4, 4.8, 2, { barrels: 1, length: 7 }));
    for (let i = 0; i < 5; i++) core.add(box(side * (8.6 + i * 0.5), -20 + i * 2.4, 4.2, 1.8, 0.7, 0.5, m.glow));
  }
  core.add(drive(m, 0, -28.4, 0.4, 2.9, 5.6));

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // The wind chest the pipes stand on curves up and out.
    const chest = mirrorRings(
      [
        [15.6, -6, 1, 5, 3.2],
        [22, -8.4, 1.2, 5.6, 3.5],
        [29.4, -9.6, 1, 4.6, 3],
        [36.6, -7.4, 0.6, 3, 2.2],
        [41.4, -1, 0.2, 1, 1],
      ],
      side
    );
    wing.add(loft(chest, m.deep, { power: 3, steps: 34 }));
    wing.add(...shells(chest, [0.03, 0.26, 0.5, 0.74], [m.shell, m.coat], { lift: 0.5, power: 3 }));
    // Nine pipes, longest in the middle of the rank, fanned like feathers.
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      const x = 18.4 + u * 21.4;
      const y = -4.2 - Math.sin(u * Math.PI) * 2.6 + u * 2.6;
      const length = 14 + 17 * Math.sin((0.16 + u * 0.72) * Math.PI) - u * 6;
      wing.add(...pipe(m, side * x, y, 1.6 - u, side * (0.02 + u * 0.3), length, 1.32 - u * 0.36, i % 2 === 0));
    }
    // A brace holds the rank, with a line of light along it.
    const brace = [
      [side * 17, 5.4, 3.6],
      [side * 25, 9.4, 3.4],
      [side * 34, 9.8, 2.6],
      [side * 42, 6, 1.6],
    ] as const;
    wing.add(conduit(brace, 0.8, m.trim));
    wing.add(
      conduit(
        brace.map(([x, y, z]) => [x, y + 0.2, z + 0.75] as const),
        0.26,
        m.glow
      )
    );
    // Bass pipes trail behind as vanes.
    for (let i = 0; i < 4; i++) {
      const vane = mirrorRings(
        [
          [19 + i * 5, -10, 0, 2, 1],
          [20.4 + i * 5.6, -17 + i * 1.3, -0.4, 1.7, 0.8],
          [21.4 + i * 6, -25 + i * 3, -0.8, 0.2, 0.2],
        ],
        side
      );
      wing.add(loft(vane, i % 2 ? m.coat : m.shell, { power: 2.2, steps: 16 }));
      wing.add(strand(side * (19.8 + i * 5.3), -13, side * (21 + i * 5.8), -21 + i * 2.4, 0.9, 0.36, m.ember));
    }
    wing.add(
      side > 0 ? turbine(m, 24, -8, 4.6, 4.8) : battery(m, -24, -8, 4.8, 4.4, { barrels: 3, length: 12, angle: 0.03 })
    );
    wing.add(bandY(side * 32, -13, 0.4, 1.6, 0.3, m.trim), drive(m, side * 32, -15, 0.4, 2, 5));
  }
  ship.rotation.z = Math.PI;
  return ship;
}
