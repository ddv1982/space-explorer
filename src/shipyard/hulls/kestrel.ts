import * as THREE from 'three';
import { box, podY } from '../kit';
import { aerofoil, cockpit, craftMaterials, fin, intake, nozzle, pair, type Chord } from '../craft';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** Elara's survey ship. Forward-swept wings carry two listening arrays ahead of the hull. */
export function buildKestrel() {
  const m = craftMaterials({
    shell: '#e2e2da',
    coat: '#0a5f5b',
    accent: '#f4a11d',
    glow: '#19efb2',
    glass: '#12b890',
  });
  const ship = new THREE.Group();

  const body: Ring[] = [
    [0, -16.8, 1.4, 0.9, 0.8],
    [0, -11, 1.8, 2.7, 1.8],
    [0, -3, 2.1, 3.5, 2.5],
    [0, 4.5, 2, 3.2, 2.6],
    [0, 10.5, 1.5, 2.1, 1.9],
    [0, 15, 1, 1.15, 1.1],
    [0, 20.8, 0.5, 0.12, 0.16],
  ];
  ship.add(
    loft(body, m.shell, { power: 2.3, steps: 44, around: 32 }),
    ...shells(body, [0.04, 0.24], [m.coat], { lift: 0.24, power: 2.3 }),
    ...shells(body, [0.76, 0.81], [m.accent], { lift: 0.1, power: 2.3 }),
    // The observation bubble sits high: she came to look.
    cockpit(m, 5.8, 3.7, 1.8, 5, 1.75),
    strip(0, -2.8, 0, -11.8, 0.5, 4.72, m.lamp)
  );
  // Survey dish under an open yoke, behind the cabin.
  const dish = new THREE.Mesh(
    new THREE.LatheGeometry(
      Array.from({ length: 10 }, (_, i) => new THREE.Vector2((i / 9) * 1.7, (i / 9) ** 2 * 0.8)),
      32
    ),
    m.edge
  );
  dish.rotation.x = Math.PI / 2;
  dish.position.set(0, -4.4, 4.5);
  ship.add(dish, box(0, -4.4, 5.1, 0.16, 0.16, 1.4, m.steel));

  const planform: Chord[] = [
    [2.4, 2.6, -11.4, 0.9, 1.9],
    [6.8, 1.6, -8.8, 1, 1.5],
    [11.2, 4.6, -3.6, 1.3, 1.05],
    [14.6, 9.6, 1.6, 1.7, 0.62],
  ];
  const canard: Chord[] = [
    [1.3, 14.2, 10.6, 1, 0.8],
    [7.2, 9.4, 7.2, 0.7, 0.32],
  ];
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    const wing = new THREE.Group();
    wing.add(
      aerofoil(planform, m.shell, { side, steps: 26 }),
      aerofoil(planform, m.coat, { side, span: [0.2, 0.99], chord: [0.72, 0.97], lift: 0.1 }),
      aerofoil(planform, m.coat, { side, span: [0.1, 0.99], chord: [0.015, 0.13], lift: 0.12 }),
      aerofoil(planform, m.accent, { side, span: [0.42, 0.6], chord: [0.17, 0.68], lift: 0.1 }),
      strip(x(8.3), 0.6, x(8), -5.4, 0.28, 1.9, m.dark)
    );
    // Listening arrays: long ribbed pods with a bright aperture along the top.
    const pod: Ring[] = [
      [x(14.6), -3.6, 1.7, 0.25, 0.25],
      [x(14.7), -0.5, 1.7, 0.95, 0.95],
      [x(14.6), 6, 1.7, 1.05, 1],
      [x(14.5), 11, 1.7, 0.6, 0.6],
      [x(14.4), 15.6, 1.7, 0.05, 0.06],
    ];
    wing.add(
      loft(pod, m.coat, { steps: 26 }),
      ...shells(pod, [0.2, 0.34], [m.accent], { lift: 0.1 }),
      strip(x(14.6), 2, x(14.5), 9.6, 0.5, 2.78, m.lamp)
    );
    for (let i = 0; i < 5; i++) wing.add(box(x(14.6), 3 + i * 1.5, 2.72, 1.5, 0.22, 0.24, m.steel));
    for (const [px, py] of [
      [6.6, -9.4],
      [9, -7.4],
      [11.2, -4.9],
    ] as const) {
      const flap = new THREE.Group();
      flap.add(
        box(0, 0, 0, 1.9, 2.5, 0.42, m.shell),
        box(0, 0.95, 0.24, 1.7, 0.4, 0.22, m.dark),
        box(0, -1.08, 0.18, 1.56, 0.26, 0.3, m.accent)
      );
      flap.position.set(x(px), py, 0.9);
      flap.rotation.set(0.12, 0, side * 0.62);
      wing.add(flap);
    }
    wing.rotation.y = -side * 0.08;
    ship.add(
      wing,
      aerofoil(canard, m.coat, { side, steps: 10 }),
      aerofoil(canard, m.accent, { side, span: [0.5, 0.98], chord: [0.04, 0.4], lift: 0.08 }),
      intake(m, x(4.2), 1.4, 2.6, 1.35, 1.1),
      nozzle(m, x(3.05), -17.4, 1.4, 1.53, 4.2),
      strip(x(4.25), -2, x(4.15), -7.4, 0.48, 4.12, m.lamp),
      podY(x(5.6), -10.4, 2.1, 0.28, 6, m.edge),
      fin(
        m.shell,
        side,
        4.9,
        2.8,
        [
          [-8, 0],
          [-13.4, 4.2],
          [-16.4, 4.6],
          [-14.6, 0],
        ],
        0.6
      ),
      fin(
        m.accent,
        side,
        4.9,
        2.8,
        [
          [-12.4, 2.9],
          [-13.5, 4.3],
          [-16.5, 4.7],
          [-15.9, 2.9],
        ],
        0.6,
        0.44
      )
    );
    for (let i = 0; i < 4; i++) ship.add(box(x(3.8), -9.6 - i, 3.86 - i * 0.12, 1.8, 0.5, 0.2, i % 2 ? m.dim : m.dark));
  }
  const nacelle: Ring[] = [
    [3.1, -15.6, 1.5, 1.55, 1.45],
    [3.7, -11, 1.9, 2, 1.85],
    [4.2, -5, 2.4, 1.85, 1.6],
    [4.2, -1, 2.6, 1.38, 1.1],
  ];
  ship.add(
    ...pair(nacelle, m.shell, { power: 2.7, steps: 26 }),
    ...pair(nacelle, m.coat, { power: 2.7, from: 0.3, to: 0.62, lift: 0.16, tuck: 0.8, steps: 10 })
  );
  return ship;
}
