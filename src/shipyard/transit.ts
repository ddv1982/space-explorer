import * as THREE from 'three';
import { box, ellipsoid, podY } from './kit';
import { bandY, cylZ, ringZ } from './bossKit';
import { loft, mirrorRings, shells, type Ring } from './loft';
import { arcRings, civilMaterials, garden, girder, hullOf, solarWing, tank, thruster } from './works';

/** An ark: a turning drum of homes between a bow shield and the drives, gardens lit along its back. */
function ark() {
  const m = civilMaterials({ coat: '#b9672f' });
  const root = new THREE.Group();
  const spine: Ring[] = [
    [0, -44, 0, 6, 4.4],
    [0, -34, 0, 9, 6],
    [0, -20, 0, 6.4, 5],
    [0, 14, 0, 6, 4.8],
    [0, 28, 0, 9.6, 5.6],
    [0, 40, 0, 6.4, 4],
    [0, 50, 0, 1, 1],
  ];
  root.add(...hullOf(spine, [0.02, 0.12, 0.22, 0.32], m, [m.steel, m.coat, m.shell]));
  root.add(...shells(spine, [0.62, 0.72, 0.82, 0.93], [m.shell, m.plain, m.coat], { lift: 0.5, power: 3.4 }));
  for (let i = 0; i < 5; i++) {
    const y = -15 + i * 7.6;
    const drum = podY(0, y, 0, 11.6, 6.6, i % 4 === 2 ? m.coat : m.shell);
    root.add(drum, bandY(0, y + 3.6, 0, 11.2, 0.6, m.steel));
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * Math.PI;
      root.add(box(Math.cos(a) * 11.7, y, Math.sin(a) * 11.7, 1, 4.2, 1, k % 2 ? m.lamp : m.steel));
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = 24 + i * 5;
    const r = 2.8 - i * 0.4;
    root.add(garden(0, y, 5.8, r, m));
  }
  for (const side of [1, -1]) {
    const pod: Ring[] = [
      [13, -45, 0, 2.4, 2.4],
      [13.6, -36, 0, 4, 3.8],
      [12, -24, 0, 2.6, 2.6],
    ];
    root.add(...hullOf(mirrorRings(pod, side), [0.05, 0.4, 0.7, 0.96], m, [m.plain, m.steel]));
    root.add(...thruster(side * 13, -45.6, 0, 2.7, m), ...thruster(side * 3.6, -45, 0, 2.6, m));
    const wing = solarWing(m, 9, 9, 7, 1);
    wing.position.set(side * 5, 25, -2);
    wing.rotation.set(0.4, 0, side > 0 ? 0 : Math.PI);
    root.add(wing);
  }
  root.rotation.set(-0.36, 0.44, -1.12);
  return root;
}

/** A tug with a long rack of freight. No two loads match. */
function freighter() {
  const m = civilMaterials({ coat: '#c25f28' });
  const teal = civilMaterials({ coat: '#2f7f86' }).coat;
  const root = new THREE.Group();
  root.add(girder([0, -36, 0], [0, 32, 0], 4.4, m.steel, m.dark));
  const cab: Ring[] = [
    [0, 28, 0, 6.6, 4.6],
    [0, 34, 0.4, 7.4, 5],
    [0, 41, 0.2, 5.2, 3.8],
    [0, 46, 0, 1.6, 1.4],
  ];
  root.add(...hullOf(cab, [0.02, 0.3, 0.58, 0.9], m, [m.shell, m.coat, m.plain]));
  root.add(box(0, 40.6, 4, 6, 0.6, 1, m.sign), girder([0, 32, 5], [0, 30, 13], 0.7, m.steel, m.dark));
  const loads = [m.coat, m.plain, teal, m.coat, teal, m.plain, m.coat];
  for (let j = 0; j < 6; j++) {
    const y = 21 - j * 9;
    for (const [k, side] of [1, -1].entries()) {
      if (j === 3 && k) {
        // One bay carries tanks instead of boxes.
        root.add(tank(-8.4, y + 1.6, 1, 4, m, m.plain));
        continue;
      }
      if (j === 1 && !k) continue;
      const skin = loads[(j * 2 + k * 3) % loads.length];
      root.add(
        loft(
          [
            [side * 8.6, y - 4, 1, 5, 4.6],
            [side * 8.6, y + 4, 1, 5, 4.6],
          ],
          skin,
          { power: 9, steps: 4, around: 40 }
        ),
        box(side * 8.6, y - 2.6, 1, 10.8, 0.7, 10, m.steel),
        box(side * 8.6, y + 2.6, 1, 10.8, 0.7, 10, m.steel),
        box(side * 12.4, y, 5.8, 1.6, 0.8, 0.4, m.lamp)
      );
    }
    root.add(box(0, y, 3.2, 3, 3, 1.6, j % 2 ? m.steel : m.coat));
  }
  for (const side of [1, -1]) {
    const pod: Ring[] = [
      [7, -44, 0, 3.4, 3.2],
      [7.4, -37, 0, 4.6, 4.2],
      [6, -31, 0, 2.6, 2.6],
    ];
    root.add(
      ...hullOf(mirrorRings(pod, side), [0.05, 0.5, 0.95], m, [m.steel, m.coat]),
      ...thruster(side * 7, -44.4, 0, 3.2, m)
    );
  }
  root.rotation.set(-0.5, 0.34, -1.24);
  return root;
}

/** The top of an orbital elevator. Cars climb the cable towards the docks. */
function elevator() {
  const m = civilMaterials({ coat: '#c25f28' });
  const root = new THREE.Group();
  root.add(cylZ(0, 0, 0, 5.2, 50, m.deep), cylZ(0, 0, 21, 8.6, 6, m.shell), cylZ(0, 0, 26, 6.4, 4, m.coat));
  root.add(cylZ(0, 0, 29, 3.6, 3, m.steel), ringZ(0, 0, 30.8, 3, 0.5, m.sign), cylZ(0, 0, -21, 7.6, 7, m.shell));
  for (const [z, radius, w, h] of [
    [6, 21, 4, 3.4],
    [-9, 15.5, 2.8, 2.6],
  ]) {
    const rim = arcRings(radius, w, h, 0, Math.PI * 2, z);
    root.add(
      loft(rim, m.deep, { power: 3, steps: 90 }),
      ...shells(
        rim,
        Array.from({ length: 13 }, (_, i) => i / 12),
        [m.shell, m.plain, m.coat],
        { lift: 0.5, power: 3.2 }
      ),
      loft(arcRings(radius, 0.4, 0.3, 0, Math.PI * 2, z + h + 0.7), m.lamp, { steps: 90, around: 8 })
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    root.add(
      girder([c * 5, s * 5, 6], [c * 18, s * 18, 6], 2, m.steel, m.dark),
      girder([c * 5, s * 5, -9], [c * 13, s * 13, -9], 1.5, m.steel, m.dark),
      box(c * 26.4, s * 26.4, 6, 3, 3, 3, i % 2 ? m.coat : m.steel),
      ellipsoid(c * 28, s * 28, 6, 0.7, 0.7, 0.7, i % 2 ? m.lamp : m.sign)
    );
  }
  for (const [x, y] of [
    [2.4, 0],
    [-2.4, 0],
    [0, 2.4],
  ])
    root.add(cylZ(x, y, -40, 0.34, 32, m.steel));
  for (const z of [-32, -44]) root.add(cylZ(0, 0, z, 3.8, 4.4, m.coat), ringZ(0, 0, z + 1, 3.9, 0.35, m.lamp));
  root.rotation.set(-1.02, 0.26, 0.2);
  return root;
}

/** A shard broken off a world: a flat old surface, sheer sides and roots of torn rock below. */
function shard(ice: boolean) {
  const hash = (a: number, b: number) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const seed = ice ? 3 : 11;
  const blocks = Array.from({ length: 46 }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / 46);
    const a = i * 2.39996 + hash(i, seed) * 0.5;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, top: hash(i, seed + 1), deep: hash(i, seed + 2) };
  });
  const shape = new THREE.PlaneGeometry(2.3, 2.3, 230, 230);
  const flat = shape.getAttribute('position');
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const n = 231;
  const inside: boolean[] = [];
  const field = (x: number, y: number) => {
    // Nearest two blocks: columns with a cleft between them.
    let [d1, d2, best] = [9, 9, blocks[0]];
    for (const block of blocks) {
      const d = Math.hypot(x - block.x, y - block.y) + 0.02 * Math.sin(x * 23 + block.top * 9) * Math.sin(y * 19);
      if (d < d1) [d2, d1, best] = [d1, d, block];
      else if (d < d2) d2 = d;
    }
    return { cleft: d2 - d1, best };
  };
  for (const under of [false, true])
    for (let i = 0; i < flat.count; i++) {
      const [x, y] = [flat.getX(i), flat.getY(i)];
      const { cleft, best } = field(x, y);
      const r = Math.hypot(best.x, best.y);
      const rough =
        Math.sin(x * 31 + y * 13) * Math.sin(y * 37 - x * 9) * 0.5 + Math.sin(x * 71) * Math.sin(y * 67) * 0.25;
      const gap = Math.min(1, cleft / 0.035);
      const strata = Math.sin(best.deep * 40) * 0.5;
      const z = under
        ? -(4 + (1 - r) * 22 * (0.55 + best.deep * 0.75)) - rough * 1.2
        : 4 + best.top * 5 * (0.4 + r) - (1 - gap) * (ice ? 5 : 7) + rough * 0.6;
      // The underside hangs in broken teeth and draws in towards the keel.
      const taper = under ? 1 - 0.3 * Math.min(1, -z / 22) : 1 + 0.02 * strata;
      position.push(x * 40 * taper, y * 27 * taper, z);
      if (!under) inside.push(r < 0.98 && Math.hypot(x, y) < 0.97 + 0.07 * strata);
      if (ice) {
        const blue = under ? 0.55 : 0.2 + 0.8 * (1 - gap);
        colour.push(0.72 - blue * 0.62 + rough * 0.05, 0.86 - blue * 0.42 + rough * 0.05, 0.95 - blue * 0.08);
      } else {
        const heat = under ? Math.max(0, 0.5 - best.deep) * 1.6 : (1 - gap) * (best.top > 0.3 ? 1 : 0.25);
        const stone = 0.1 + best.top * 0.07 + rough * 0.03;
        colour.push(stone + heat * 2.6, stone * 0.8 + heat * 0.62, stone * 0.72 + heat * 0.07);
      }
    }
  const at = (i: number, j: number) => j * n + i;
  /** Sheer sides in courses, each stepping in or out like bedded rock. */
  const wall = (p: number, q: number) => {
    const courses = 14;
    const start = position.length / 3;
    for (let c = 0; c <= courses; c++)
      for (const v of [p, q]) {
        const u = c / courses;
        const top = position.slice(v * 3, v * 3 + 3);
        const low = position.slice((v + n * n) * 3, (v + n * n) * 3 + 3);
        const bed = c && c < courses ? 1 + 0.035 * (hash(c, seed) - 0.5) + 0.012 * Math.sin(top[0] * 1.7 + c) : 1;
        for (let k = 0; k < 3; k++) position.push((top[k] + (low[k] - top[k]) * u) * (k < 2 ? bed : 1));
        const shade = 0.75 + 0.5 * hash(c, seed + 4);
        const [r0, g0, b0] = ice ? [0.3, 0.58, 0.82] : [0.13, 0.095, 0.085];
        const deep = 1 - 0.55 * u;
        const ember = ice ? 0 : Math.max(0, u - 0.55) * Math.max(0, Math.sin(top[0] * 0.35 + 2) * 1.3);
        colour.push(
          r0 * shade * deep + ember * 2.4,
          g0 * shade * deep + ember * 0.55,
          b0 * shade * deep + ember * 0.06
        );
      }
    for (let c = 0; c < courses; c++) {
      const a = start + c * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      const full = [a, b, c, d].filter((k) => inside[k]).length;
      if (full < 4) continue;
      const k = n * n;
      index.push(a, c, b, b, c, d, a + k, b + k, c + k, b + k, d + k, c + k);
      // Walls where a neighbour is missing.
      for (const [p, q, x, y] of [
        [a, b, i, j - 1],
        [d, c, i, j + 1],
        [c, a, i - 1, j],
        [b, d, i + 1, j],
      ]) {
        const open = x < 0 || y < 0 || x >= n - 1 || y >= n - 1;
        const solid = !open && [at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)].every((v) => inside[v]);
        if (!solid) wall(p, q);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const root = new THREE.Group();
  const material = ice
    ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, clearcoat: 0.7, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
  root.add(new THREE.Mesh(geometry, material));
  // Smaller pieces drift beside it.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.2 + 0.4;
    const chip = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.1 + hash(i, 5) * 1.7, 0),
      new THREE.MeshStandardMaterial({
        color: ice ? '#a9d6ee' : '#3c2c28',
        roughness: ice ? 0.3 : 0.9,
        flatShading: true,
      })
    );
    chip.position.set(Math.cos(a) * (41 + hash(i, 8) * 4), Math.sin(a) * (27 + hash(i, 9) * 4), hash(i, 7) * 12 - 8);
    chip.scale.set(1.4, 0.8, 0.9);
    chip.rotation.set(a, a * 2, a * 3);
    root.add(chip);
  }
  root.rotation.set(-0.95, 0.24, ice ? 0.3 : -0.24);
  return root;
}

// Traffic on the far side of the combat plane.
export function buildTransit(variant: number) {
  return [ark, freighter, elevator, () => shard(true), () => shard(false)][variant]();
}
