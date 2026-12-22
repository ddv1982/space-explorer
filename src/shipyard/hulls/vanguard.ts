import * as THREE from 'three';
import { box, podY } from '../kit';
import { aerofoil, cockpit, craftMaterials, fin, gun, intake, nozzle, pair, type Chord } from '../craft';
import { strip } from '../lightCraftParts';
import { loft, shells, type Ring } from '../loft';

/** Survey interceptor. A needle fuselage blended into a cranked delta, with two open drive nacelles. */
export function buildVanguard() {
  const m = craftMaterials({
    shell: '#dfe4e8',
    coat: '#15406f',
    accent: '#f2660f',
    glow: '#22c4ff',
    glass: '#0a8fd0',
  });
  const ship = new THREE.Group();

  const body: Ring[] = [
    [0, -16.6, 1.5, 1, 0.9],
    [0, -12, 1.7, 2.3, 1.7],
    [0, -5, 1.9, 3.3, 2.4],
    [0, 3, 1.8, 3.1, 2.5],
    [0, 9, 1.4, 2.2, 1.9],
    [0, 14.5, 0.9, 1.2, 1.1],
    [0, 20.4, 0.5, 0.14, 0.16],
  ];
  // The chine carries the fuselage out into the wing without a step.
  const chine: Ring[] = [
    [0, -14.5, 0.9, 3.4, 0.5],
    [0, -8, 1, 6.6, 0.95],
    [0, 0, 1, 6.1, 1],
    [0, 6, 0.9, 4.1, 0.85],
    [0, 12.5, 0.7, 1.9, 0.5],
    [0, 17.4, 0.5, 0.25, 0.15],
  ];
  ship.add(
    loft(chine, m.coat, { power: 2.2, steps: 36, around: 32 }),
    loft(body, m.shell, { power: 2.3, steps: 44, around: 32 }),
    ...shells(body, [0.03, 0.22, 0.42], [m.coat, m.shell], { lift: 0.22, power: 2.3 }),
    ...shells(body, [0.74, 0.8], [m.accent], { lift: 0.09, power: 2.3 })
  );
  // Dorsal spine: a lit conduit between two raised rails.
  ship.add(
    loft(
      [
        [0, -14, 3, 0.5, 0.4],
        [0, -8, 3.9, 1.15, 0.8],
        [0, -1.6, 4.1, 1.2, 0.8],
        [0, 1.2, 3.9, 0.5, 0.5],
      ],
      m.dark,
      { power: 3 }
    ),
    strip(0, -2, 0, -11.4, 0.55, 4.86, m.lamp),
    cockpit(m, 5.2, 3.5, 1.72, 4.7, 1.62)
  );

  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    const wing = new THREE.Group();
    const planform: Chord[] = [
      [2.4, 8.4, -10.6, 0.9, 2],
      [6, 4.6, -11, 0.8, 1.7],
      [11.4, -2, -11.4, 0.3, 1.05],
      [15.6, -7, -13.6, -0.5, 0.5],
    ];
    wing.add(
      aerofoil(planform, m.shell, { side, steps: 26 }),
      // Armoured leading edge, then the livery flash behind it.
      aerofoil(planform, m.coat, { side, span: [0.16, 0.99], chord: [0.015, 0.15], lift: 0.12 }),
      aerofoil(planform, m.accent, { side, span: [0.46, 0.7], chord: [0.2, 0.74], lift: 0.1 }),
      aerofoil(planform, m.coat, { side, span: [0.75, 0.97], chord: [0.3, 0.72], lift: 0.09 }),
      strip(x(8.4), 0.1, x(8.1), -6.4, 0.3, 1.62, m.dark),
      strip(x(11.7), -5.4, x(11.5), -9, 0.3, 1.1, m.dark)
    );
    // Split flaps on exposed hinges.
    for (const [px, py, w, l] of [
      [8.4, -12, 2.1, 2.9],
      [10.7, -12.3, 2, 2.6],
      [12.9, -13.1, 1.8, 2.3],
    ] as const) {
      const flap = new THREE.Group();
      flap.add(
        box(0, 0, 0, w, l, 0.42, m.shell),
        box(0, l * 0.36, 0.26, w * 0.9, l * 0.2, 0.24, m.dark),
        box(0, -l * 0.42, 0.18, w * 0.82, l * 0.12, 0.3, m.accent)
      );
      flap.position.set(x(px), py, 0.4);
      flap.rotation.set(0.14, 0, side * 0.1);
      wing.add(flap);
    }
    // Wingtip rails with running lights.
    wing.add(
      loft(
        [
          [x(15.7), -15.4, -0.4, 0.2, 0.2],
          [x(15.7), -11.5, -0.4, 0.62, 0.62],
          [x(15.6), -6.5, -0.4, 0.6, 0.6],
          [x(15.4), -2.4, -0.4, 0.08, 0.1],
        ],
        m.coat,
        { steps: 16 }
      ),
      strip(x(15.7), -6.2, x(15.75), -12.4, 0.46, 0.22, m.lamp)
    );
    wing.rotation.y = side * 0.1;
    ship.add(wing);

    // The gun sits in the wing root, clear of the intake.
    ship.add(gun(m, x(6.7), 6.6, 1.5, 7.4, 0.42));
    ship.add(intake(m, x(4.4), 2.6, 2.7, 1.42, 1.12));
  }

  const nacelle: Ring[] = [
    [3.3, -15.6, 1.6, 1.62, 1.5],
    [3.9, -11, 2, 2.1, 1.95],
    [4.4, -5, 2.5, 1.95, 1.7],
    [4.4, 0.2, 2.7, 1.45, 1.15],
  ];
  ship.add(...pair(nacelle, m.shell, { power: 2.7, steps: 26 }));
  ship.add(...pair(nacelle, m.coat, { power: 2.7, from: 0.34, to: 0.64, lift: 0.16, tuck: 0.8, steps: 10 }));
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    // Louvres show the drive glow under the skin.
    for (let i = 0; i < 5; i++)
      ship.add(
        box(x(3.95 - i * 0.05), -9.3 - i * 0.92, 4.2 - i * 0.12, 1.9, 0.5, 0.2, m.dark),
        box(x(3.95 - i * 0.05), -9.72 - i * 0.92, 4.16 - i * 0.12, 1.6, 0.2, 0.16, m.dim)
      );
    ship.add(
      strip(x(4.45), -1.2, x(4.4), -6.6, 0.5, 4.32, m.lamp),
      podY(x(5.95), -10.5, 2.3, 0.3, 6.4, m.edge),
      nozzle(m, x(3.2), -17.4, 1.5, 1.6, 4.2)
    );
    const blade = [
      [-7.6, 0],
      [-12.6, 4.6],
      [-15.2, 4.9],
      [-14.4, 0],
    ] as const;
    ship.add(
      fin(m.shell, side, 5.4, 3, blade, 0.72),
      fin(
        m.accent,
        side,
        5.4,
        3,
        [
          [-11.6, 3.2],
          [-12.7, 4.7],
          [-15.3, 5],
          [-15, 3.2],
        ],
        0.72,
        0.44
      )
    );
  }
  return ship;
}
