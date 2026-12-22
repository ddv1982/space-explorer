import * as THREE from 'three';
import { cylZ, ringZ, slab, strand, type Pt } from './bossKit';
import { capitalMaterials, turbine } from './capital';
import { ellipsoid } from './kit';

/** The arc's centre, just past the frame's inner edge. */
const CX = 58;
const SWEEP = 1.2;

function arc(inner: number, outer: number, from: number, to: number, steps = 8): Pt[] {
  const at = (r: number, i: number) => {
    const a = Math.PI + from + ((to - from) * i) / steps;
    return [CX + Math.cos(a) * r, Math.sin(a) * r] as const;
  };
  const row = Array.from({ length: steps + 1 }, (_, i) => i);
  return [...row.map((i) => at(outer, i)), ...row.reverse().map((i) => at(inner, i))];
}

/** One half of the yard the Architect works in. The other half is its mirror image. */
export function buildArchitectShell() {
  const m = capitalMaterials({
    shell: '#4a2038',
    coat: '#e6cb95',
    trim: '#c58a30',
    glow: '#ffb03a',
    hot: '#fff3cf',
    ports: '#ffd98a',
  });
  const half = new THREE.Group();
  const place = (z: number, mesh: THREE.Object3D) => {
    mesh.position.z += z;
    half.add(mesh);
  };
  // Three ribs carry it. The star shows through the bays between them.
  for (const [inner, outer, z, material] of [
    [98, 102.5, 0, m.shell],
    [84, 87.5, 1.6, m.shell],
    [72.5, 76, 3.2, m.trim],
  ] as const)
    place(z, slab(arc(inner, outer, -SWEEP, SWEEP, 40), 3.4, 0.5, material));
  place(5.6, slab(arc(73.4, 74.2, -SWEEP * 0.97, SWEEP * 0.97, 40), 0.8, 0.1, m.glow));

  const bays = 11;
  for (let i = 0; i < bays; i++) {
    const from = -SWEEP + (i / bays) * SWEEP * 2;
    const width = (SWEEP * 2) / bays;
    const mid = from + width / 2 + Math.PI;
    // Armour on the outer walk, some bays still waiting for theirs.
    if (i % 4 !== 2)
      place(3.2, slab(arc(88.6, 97, from + 0.018, from + width - 0.018), 2.4, 0.5, i % 3 ? m.coat : m.trim));
    if (i % 3 !== 1)
      place(4.4, slab(arc(76.8, 83.2, from + 0.03, from + width - 0.03), 1.6, 0.4, i % 2 ? m.shell : m.coat));
    // Lattice where the plates are missing.
    const spoke = (r: number, a: number): [number, number] => [CX + Math.cos(a) * r, Math.sin(a) * r];
    for (const [a, b] of [
      [from + Math.PI, from + width + Math.PI],
      [from + width + Math.PI, from + Math.PI],
    ])
      half.add(strand(...spoke(74, a), ...spoke(100, b), 1.4, 1.1, m.dark));
    // A tooth on the inner rim, and a lamp at its point.
    const [x, y] = spoke(70.5, mid);
    const tooth = slab(
      [
        [-2.6, 2.6],
        [2.6, 2.6],
        [1.1, -4],
        [-1.1, -4],
      ],
      2.6,
      0.4,
      i % 2 ? m.trim : m.coat
    );
    tooth.position.set(x, y, 5);
    tooth.rotation.z = mid + Math.PI / 2 + Math.PI;
    half.add(tooth, ellipsoid(x, y, 8, 0.9, 0.9, 0.7, m.hot));
    // A tall spire outside every other bay.
    if (i % 2 === 0) {
      const [sx, sy] = spoke(101.5, mid);
      const spire = slab(
        [
          [-2.4, 0],
          [2.4, 0],
          [0.3, 9.5],
          [-0.3, 9.5],
        ],
        2,
        0.5,
        m.trim
      );
      spire.position.set(sx, sy, 1);
      spire.rotation.z = mid - Math.PI / 2;
      half.add(spire);
    }
  }
  // Two joints where the arms used to dock, and the hinge the whole half turns on.
  for (const a of [-0.5, 0.5]) {
    const x = CX + Math.cos(Math.PI + a) * 86;
    const y = Math.sin(Math.PI + a) * 86;
    place(4, turbine(m, x, y, 2, 7.6));
  }
  const hub = CX - 93;
  half.add(
    cylZ(hub, 0, 4, 9.6, 5, m.shell, 48),
    ringZ(hub, 0, 7, 8.6, 1.1, m.trim),
    cylZ(hub, 0, 6.8, 6.4, 1.4, m.dark, 40),
    ringZ(hub, 0, 8, 4.8, 0.4, m.glow),
    ellipsoid(hub, 0, 7.6, 2.6, 2.6, 1.2, m.hot)
  );
  return half as THREE.Object3D;
}
