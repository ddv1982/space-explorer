import * as THREE from 'three';
import { box, ellipsoid } from './kit';
import { cylZ, ringZ, strand } from './bossKit';
import { battery, capitalMaterials, conduit, drive, hullParts, stump, turbine } from './capital';
import { loft, shells, type Ring } from './loft';

/** A point on a blade: it leaves the hub at `from` and winds as it goes out. */
const wind = (from: number, turn: number, r0: number, r1: number) => (u: number) => {
  const a = from + turn * u;
  const r = r0 + (r1 - r0) * u;
  // The frame is wider than it is tall.
  return [Math.cos(a) * r, Math.sin(a) * r * 0.74, a] as const;
};

/** A swarm that grew into one machine: scythes wound around a comb that burns inside. */
export function buildHiveMaelstrom() {
  const m = capitalMaterials({
    shell: '#5a2838',
    coat: '#f0961c',
    trim: '#d89a4c',
    glow: '#ff3f6e',
    hot: '#ffe3d0',
    ports: '#ff8a5a',
  });
  const { ship, core, drive: engineWing, battery: gunWing } = hullParts();

  core.add(cylZ(0, 0, 0.6, 14.4, 5.4, m.deep, 6), cylZ(0, 0, 3.2, 12.8, 1.6, m.shell, 6));
  // Comb around the heart. Some cells are sealed, some burn.
  const pitch = 3.5;
  for (let q = -3; q <= 3; q++)
    for (let r = -3; r <= 3; r++) {
      if (Math.abs(q + r) > 3 || (Math.abs(q) < 2 && Math.abs(r) < 2 && Math.abs(q + r) < 2)) continue;
      const x = pitch * (q + r / 2);
      const y = pitch * r * 0.866;
      const lit = (q * 7 + r * 13 + 40) % 3 === 0;
      const cell = cylZ(x, y, 4.4, 1.95, 1.4, lit ? m.dark : m.coat, 6);
      core.add(cell, lit ? ellipsoid(x, y, 5, 1.35, 1.35, 0.7, m.glow) : cylZ(x, y, 5.2, 1.1, 0.4, m.trim, 6));
    }
  core.add(
    cylZ(0, 0, 5, 5.6, 2, m.dark, 40),
    ringZ(0, 0, 6.2, 5.4, 0.7, m.coat),
    ellipsoid(0, 0, 5.9, 4.2, 4.2, 1.2, m.ember),
    ellipsoid(0, 0, 6.6, 2.3, 2.3, 1.1, m.hot)
  );
  for (let i = 0; i < 3; i++) core.add(ringZ(0, 0, 6.8, 3.6, 0.28, m.trim, 1.3, (i / 3) * Math.PI * 2));

  // Mandibles at the bow and a sting at the stern.
  for (const side of [1, -1]) {
    const jaw: Ring[] = [
      [side * 5, 11, 1, 3.2, 2.6],
      [side * 9, 18, 1.2, 2.8, 2.4],
      [side * 7.8, 25, 0.8, 1.8, 1.6],
      [side * 2.6, 30.4, 0.2, 0.2, 0.3],
    ];
    core.add(loft(jaw, m.shell, { power: 2.5 }), ...shells(jaw, [0.08, 0.36, 0.66], [m.coat, m.shell], { lift: 0.45 }));
    core.add(
      ellipsoid(side * 3.6, 14.4, 4, 1.7, 2.3, 1.2, m.glow),
      ellipsoid(side * 3.7, 14.9, 4.7, 0.8, 1.1, 0.7, m.hot)
    );
    core.add(drive(m, side * 5.4, -17.6, 0.4, 2.1, 5));
  }
  const sting: Ring[] = [
    [0, -10, 1, 6.4, 3.6],
    [0, -17, 1.2, 5.4, 3.4],
    [0, -23, 0.8, 3.6, 2.6],
    [0, -30.5, 0, 0.3, 0.3],
  ];
  core.add(
    loft(sting, m.deep, { power: 2.3 }),
    ...shells(sting, [0.08, 0.3, 0.52, 0.74], [m.coat, m.shell], { lift: 0.5 })
  );
  core.add(stump(m, 1, 13, -1, 0.6, 9, 5), stump(m, -1, 13, -1, 0.6, 9, 5));

  // One wing is the other turned half way round, so the whole ship seems to spin.
  const build = (wing: THREE.Group, guns: boolean) => {
    const arm = new THREE.Group();
    for (const [i, from] of [-1.0, -0.3, 0.42].entries()) {
      const at = wind(from, 1.02, 11, 45 - i * 2);
      const blade: Ring[] = [0, 0.18, 0.4, 0.62, 0.82, 1].map((u) => {
        const [x, y] = at(u);
        const w = [3.4, 4.6, 5, 4, 2.4, 0.15][Math.round(u * 5)];
        return [x, y, 1.6 - u * 1.8 + i * 0.5, w, w * 0.55];
      });
      arm.add(loft(blade, i === 1 ? m.deep : m.shell, { power: 2.4, steps: 44 }));
      arm.add(...shells(blade, [0.06, 0.24, 0.42, 0.6, 0.78], [m.coat, m.shell], { lift: 0.5, power: 2.5 }));
      // A hot edge on the inside of each scythe.
      const edge = [0.2, 0.4, 0.6, 0.8, 0.95].map((u) => {
        const [x, y, a] = at(u);
        const w = 3.8 * (1 - u * 0.8);
        return [x - Math.sin(a) * w, y + Math.cos(a) * w, 2.8 - u * 2] as const;
      });
      arm.add(conduit(edge, 0.34, m.glow));
      for (let k = 1; k < 5; k++) {
        const [x, y, a] = at(k * 0.17 + 0.08);
        const rib = box(x, y, 4 - k * 0.4 + i * 0.4, 0.7, 4.4 - k * 0.5, 0.6, m.trim);
        rib.rotation.z = a;
        arm.add(rib);
      }
    }
    const [hx, hy] = wind(-0.3, 1.02, 11, 43)(0.36);
    arm.add(
      guns
        ? battery(m, hx, hy, 4.6, 4.6, { barrels: 2, length: 12, angle: Math.PI + 0.06 })
        : turbine(m, hx, hy, 4.2, 5)
    );
    arm.add(strand(13, -6, 21, -9, 3.6, 0.5, m.ember));
    if (guns) arm.rotation.z = Math.PI;
    wing.add(arm);
  };
  build(engineWing, false);
  build(gunWing, true);
  ship.rotation.z = Math.PI;
  return ship;
}
