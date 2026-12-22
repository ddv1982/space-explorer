import { box, ellipsoid, podY, slab } from './kit';
import { bandY, cylZ, ringZ, sided, strand, type Pt } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** Part of a ring with square-cut teeth on its rim, in the plane of the deck. */
function toothed(
  cx: number,
  cy: number,
  inner: number,
  rim: number,
  tooth: number,
  from: number,
  to: number,
  teeth: number
) {
  const at = (r: number, a: number): Pt => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const points: Pt[] = [];
  const pitch = (to - from) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = from + i * pitch;
    points.push(at(rim, a), at(rim, a + pitch * 0.2), at(rim + tooth, a + pitch * 0.32));
    points.push(at(rim + tooth, a + pitch * 0.68), at(rim, a + pitch * 0.8));
  }
  points.push(at(rim, to));
  const steps = Math.max(6, teeth * 2);
  for (let i = steps; i >= 0; i--) points.push(at(inner, from + ((to - from) * i) / steps));
  return points;
}

/** A siege engine built like a movement: a drill bow, an escapement at the heart and two great wheel rims for wings. */
export function buildMarshalVectra() {
  const m = capitalMaterials({
    shell: '#4a5c74',
    coat: '#e4d6b6',
    trim: '#d2932f',
    glow: '#ff9a3c',
    hot: '#fff0c4',
    ports: '#ffd27a',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  const spine: Ring[] = [
    [0, -27, 0, 4.4, 2.4],
    [0, -21, 0.4, 7.4, 3.8],
    [0, -12, 0.6, 9, 4.4],
    [0, -2, 0.4, 9.6, 3.6],
    [0, 8, 0.4, 8.2, 4],
    [0, 14, 0.2, 5.6, 3.6],
  ];
  core.add(loft(spine, m.deep, { power: 4 }));
  core.add(...shells(spine, [0.02, 0.15, 0.28], [m.coat, m.shell], { lift: 0.6, power: 4 }));

  // The escape wheel turns the whole ship. Its reactor burns through the spokes.
  const half = Math.PI;
  for (const turn of [0, half]) {
    core.add(slab(toothed(0, 0, 9.4, 12.2, 2.1, turn, turn + half, 11), 1.9, 0.35, m.coat, 4.2));
    core.add(slab(toothed(0, 0, 6.2, 8, 1.1, turn, turn + half, 8), 1.3, 0.25, m.trim, 5.2));
  }
  core.add(
    cylZ(0, 0, 3.9, 10.4, 1.4, m.dark, 44),
    ringZ(0, 0, 5.5, 9.3, 0.3, m.glow),
    ringZ(0, 0, 6.2, 11.2, 0.28, m.trim),
    ellipsoid(0, 0, 5, 5.9, 5.9, 1.1, m.ember),
    ellipsoid(0, 0, 5.9, 3, 3, 1.1, m.hot)
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    const spoke = box(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 6.7, 7, 0.9, 0.8, m.trim);
    spoke.rotation.z = a;
    core.add(spoke, cylZ(Math.cos(a + 0.5) * 11, Math.sin(a + 0.5) * 11, 6.3, 0.55, 0.5, m.dark, 12));
  }

  // The drill: stepped collars that narrow to a hot point, with a flute wound around them.
  for (let i = 0; i < 6; i++) {
    const r = 5.4 - i * 0.82;
    const y = 15 + i * 2.35;
    core.add(podY(0, y, 0.8, r, 2.5, i % 2 ? m.trim : m.coat), bandY(0, y + 1.2, 0.8, r * 0.98, 0.32, m.dark));
  }
  const flute = Array.from({ length: 34 }, (_, i) => {
    const u = i / 33;
    const a = u * Math.PI * 6.4;
    const r = 5.7 - u * 5;
    return [Math.sin(a) * r, 14 + u * 15, 0.8 + Math.cos(a) * r] as const;
  });
  core.add(conduit(flute, 0.42, m.glow), ellipsoid(0, 29.4, 0.8, 0.9, 1.4, 0.9, m.hot));

  // Bridge tower with its lit slit, and the winding drum behind it.
  const tower: Ring[] = [
    [0, -24, 5, 1.8, 1.6],
    [0, -19, 6.4, 3, 2.4],
    [0, -14.5, 6.6, 2.6, 2],
  ];
  core.add(loft(tower, m.shell, { power: 4 }), box(0, -14.3, 8.3, 3.8, 0.6, 0.5, m.hot));
  core.add(drive(m, 0, -28, 0.4, 3, 6));

  for (const side of [1, -1]) {
    // Pallet arms clasp the wheel from both sides, as an anchor does in a clock.
    const pallet = mirrorRings(
      [
        [8.4, -15, 2.4, 2.2, 2.2],
        [14.6, -10, 3, 2.7, 2.6],
        [17.2, -1, 3, 2.6, 2.6],
        [15.4, 8, 2.6, 2.4, 2.4],
        [10.2, 14, 2, 2, 2.2],
        [7.4, 21, 1.2, 0.7, 1.2],
      ],
      side
    );
    core.add(loft(pallet, m.shell, { power: 3.6 }));
    core.add(...shells(pallet, [0.06, 0.3, 0.56, 0.8], [m.coat, m.shell], { lift: 0.4, power: 3.6 }));
    core.add(strand(side * 12.6, 11.6, side * 8, 19.4, 4, 0.45, m.glow));
    core.add(battery(m, side * 16.4, 3.6, 5.6, 2.3, { barrels: 2, length: 7.4 }));
    core.add(stump(m, side, 18.4, -4, 0.8, 9, 5.4), drive(m, side * 5.6, -26.4, 0.4, 2.2, 5));
    for (let i = 0; i < 4; i++) {
      core.add(box(side * 7.6, -22 + i * 2, 4, 2.6, 1.1, 0.9, i % 2 ? m.trim : m.dark));
      core.add(box(side * 9.2, -22 + i * 2, 3.4, 0.6, 0.6, 0.5, m.glow));
    }
  }

  for (const [wing, side] of [
    [engineWing, 1],
    [gunWing, -1],
  ] as const) {
    // A quarter of a great wheel, teeth out. Its centre lies on the keel, so both rims share one circle.
    const rim = (inner: number, outer: number, tooth: number, a: number, b: number, teeth: number) =>
      sided(side, toothed(0, -2, inner, outer, tooth, a, b, teeth));
    wing.add(slab(rim(32.6, 39.6, 3.6, -0.76, 0.72, 11), 3.2, 0.5, m.coat, -1.2));
    wing.add(slab(rim(34, 37.8, 0.01, -0.72, 0.68, 11), 1, 0.3, m.shell, 2.4));
    wing.add(ringZ(0, -2, 3.7, 33.2, 0.42, m.trim, 1.4, side > 0 ? -0.72 : Math.PI - 0.68));
    wing.add(ringZ(0, -2, 3.5, 35.9, 0.3, m.glow, 1.3, side > 0 ? -0.68 : Math.PI - 0.62));
    for (let i = 0; i < 6; i++) {
      const a = -0.6 + i * 0.24;
      wing.add(cylZ(side * Math.cos(a) * 38.4, Math.sin(a) * 38.4 - 2, 2.2, 0.75, 0.9, m.dark, 14));
    }
    // Spokes carry the rim. Light falls through the gaps between them.
    for (const [a, w] of [
      [-0.56, 1.9],
      [0.5, 1.9],
    ]) {
      const ray = (r: number, z: number, width: number, h: number) =>
        [Math.cos(a) * r, Math.sin(a) * r - 2, z, width, h] as const;
      const spoke = mirrorRings([ray(17, 1, w * 1.3, 2), ray(25, 1, w, 1.7), ray(35, 0.6, w * 1.2, 1.8)], side);
      wing.add(loft(spoke, m.deep, { power: 4 }), ...shells(spoke, [0.12, 0.6], [m.trim], { lift: 0.3, power: 4 }));
    }
    const arm = mirrorRings(
      [
        [16.6, -4, 1, 6, 3],
        [23, -3.4, 1.2, 7, 3.4],
        [30, -2.6, 0.9, 5.8, 2.9],
        [36.4, -2, 0.5, 4.2, 2.2],
      ],
      side
    );
    wing.add(loft(arm, m.shell, { power: 4 }));
    wing.add(...shells(arm, [0.04, 0.72], [m.coat], { lift: 0.5, power: 4 }));
    wing.add(
      side > 0 ? turbine(m, 26, -3, 4.6, 6.4) : battery(m, -26, -3, 5.4, 5.4, { barrels: 3, length: 15, angle: 0.02 })
    );
    // Hammers at the tips strike the hour.
    const tip = mirrorRings(
      [
        [27, 21, 0.4, 2.6, 2.2],
        [25, 25, 0.4, 3.2, 2.6],
        [22.6, 29, 0.2, 1.8, 1.6],
      ],
      side
    );
    wing.add(loft(tip, m.shell, { power: 4 }), ...shells(tip, [0.3], [m.trim], { lift: 0.4, power: 4 }));
    wing.add(ellipsoid(side * 22.2, 29.4, 0.6, 0.8, 0.8, 0.8, m.hot));
    wing.add(drive(m, side * 22.4, -14, 0.4, 2.7, 6), drive(m, side * 28.4, -13, 0.2, 2.2, 5.4));
  }
  ship.rotation.z = Math.PI;
  return ship;
}
