import * as THREE from 'three';
import { cockpit, craftMaterials, nozzle } from '../craft';
import { box, ellipsoid, podY } from '../kit';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

const RADIUS = 14.4;

/** Temporal prototype. A black needle hangs inside a broken ring that never quite closes. */
export function buildEclipse() {
  const m = craftMaterials({
    shell: '#1a1a26',
    coat: '#c98a24',
    accent: '#f6dfa4',
    glow: '#ffc24a',
    hot: '#fffbe6',
    glass: '#ffd77a',
    wear: 0.16,
    metalness: 0.55,
    calm: 1,
  });
  const ship = new THREE.Group();
  const needle: Ring[] = [
    [0, -16.4, 1.4, 0.8, 0.8],
    [0, -10, 1.8, 2.3, 1.8],
    [0, -2, 2.1, 2.9, 2.5],
    [0, 5, 1.8, 2.1, 1.9],
    [0, 12, 1.2, 1, 1],
    [0, 20.6, 0.7, 0.08, 0.1],
  ];
  ship.add(
    loft(needle, m.shell, { power: 2.1, steps: 46, around: 32 }),
    ...shells(needle, [0.4, 0.6], [m.coat], { lift: 0.12, power: 2.1 }),
    ...shells(needle, [0.1, 0.14], [m.coat], { lift: 0.2, power: 2.1 }),
    ...shells(needle, [0.66, 0.7], [m.coat], { lift: 0.14, power: 2.1 }),
    ...shells(needle, [0.88, 0.985], [m.coat], { lift: 0.05, power: 2.1 }),
    cockpit(m, 3.4, 3.4, 1.4, 4.2, 1.4),
    // The fold itself: a black sun in a bright iris.
    new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.26, 10, 40), m.hot).translateY(-5.6).translateZ(4.4),
    ellipsoid(0, -5.6, 4.1, 1.5, 1.5, 0.9, m.dark)
  );
  const arc = (r: number, tube: number, from: number, sweep: number, z: number, material: THREE.Material, flat = 1) => {
    // Turn the geometry, not the mesh: the baker fits the hull to its bounds.
    const curve = new THREE.TorusGeometry(r, tube, 12, Math.ceil(sweep * 32), sweep).rotateZ(from);
    const ring = new THREE.Mesh(curve, material);
    ring.scale.z = flat;
    ring.position.set(0, -1.6, z);
    return ring;
  };
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    // Angles run from the nose, so both halves break at the front and the tail.
    const span = (r: number, tube: number, a: number, b: number, z: number, material: THREE.Material, flat?: number) =>
      arc(r, tube, side > 0 ? Math.PI / 2 - b : Math.PI / 2 + a, b - a, z, material, flat);
    ship.add(
      span(RADIUS - 0.2, 2.1, 0.46, 2.6, 1, m.coat, 0.8),
      span(RADIUS + 0.35, 1.2, 0.66, 1.14, 1.85, m.shell, 0.95),
      span(RADIUS + 0.35, 1.2, 1.4, 1.86, 1.85, m.shell, 0.95),
      span(RADIUS + 0.35, 1.2, 2.12, 2.4, 1.85, m.shell, 0.95),
      span(RADIUS - 1.6, 0.36, 0.5, 2.56, 1.9, m.lamp),
      span(RADIUS + 0.4, 0.2, 0.66, 2.42, 3, m.accent),
      // A second, smaller arc runs ahead of the first.
      span(8.8, 0.6, 0.76, 1.6, 1.6, m.coat),
      span(8.8, 0.24, 0.8, 1.56, 2.2, m.lamp)
    );
    for (const a of [0.46, 2.6]) {
      const px = Math.sin(a) * RADIUS;
      const py = Math.cos(a) * RADIUS - 1.6;
      ship.add(ellipsoid(x(px), py, 1.3, 1.65, 1.65, 1.5, m.accent), ellipsoid(x(px), py, 2, 0.95, 0.95, 1, m.hot));
    }
    // Clock marks around the rim.
    for (let i = 0; i < 9; i++) {
      const a = 0.66 + i * 0.22;
      const mark = box(0, 0, 0, 0.26, i % 4 === 0 ? 1.9 : 1.1, 0.4, m.accent);
      mark.position.set(x(Math.sin(a) * (RADIUS + 0.4)), Math.cos(a) * (RADIUS + 0.4) - 1.6, 2.86);
      mark.rotation.z = -side * a;
      ship.add(mark);
    }
    // Two spars are all that hold the ring.
    for (const [y, tip] of [
      [2, 3.2],
      [-7.4, -8.6],
    ] as const) {
      const reach = Math.sqrt(RADIUS ** 2 - (tip + 1.6) ** 2);
      ship.add(
        strip(x(1.6), y, x(reach), tip, 1.05, 1.5, m.shell, 0.8),
        strip(x(2.6), y + 0.1, x(reach - 1), tip - 0.05, 0.24, 2.36, m.lamp)
      );
    }
    ship.add(
      nozzle(m, x(2.6), -17, 1.4, 1.3, 3.8),
      podY(x(2.5), -10.4, 1.7, 1.25, 7, m.coat),
      podY(x(2.5), -6.6, 1.7, 0.85, 1.4, m.steel)
    );
  }
  return ship;
}
