import * as THREE from 'three';
import { bandY, cylZ, ringZ } from '../../bossKit';
import { aerofoil, cockpit, fin, gun, intake, nozzle, pair, type Chord } from '../../craft';
import { box, ellipsoid, podY } from '../../kit';
import { strip } from '../../lightCraftParts';
import { loft, shells, type Ring } from '../../loft';
import { banded, foundry, furnace, launch, pipe, twin } from './kit';

/** Fighter: a barrel-chested ram-jet with its wings swept forward past the nose. */
export function buildFighter() {
  const m = foundry('#c52d17', '#ff6a1e');
  const body: Ring[] = [
    [0, -13, 1.6, 1.9, 1.7],
    [0, -8, 2, 3.5, 2.8],
    [0, 0, 2.1, 3.9, 3],
    [0, 7, 1.9, 3.2, 2.5],
    [0, 13, 1.6, 2.6, 2],
  ];
  const wing: Chord[] = [
    [2.6, 1.4, -8.6, 1.6, 1.9],
    [9, 4.6, -3.6, 1.3, 1.3],
    [15.4, 11.4, 5.4, 0.8, 0.6],
  ];
  return launch(
    loft(body, m.coat, { power: 2.6 }),
    shells(body, [0.06, 0.3, 0.52], [m.shell], { lift: 0.3 }),
    shells(body, [0.8, 0.97], [m.accent], { lift: 0.24 }),
    intake(m, 0, 14.2, 1.6, 2.6, 2, 3),
    cockpit(m, 5, 4, 1.15, 3, 1.1),
    furnace(m, 0, -4.4, 4.7, 2.5),
    nozzle(m, 0, -13.6, 1.6, 2.1, 4),
    twin((side) => [
      aerofoil(wing, m.accent, { side }),
      aerofoil(wing, m.coat, { side, span: [0.06, 0.46], chord: [0.44, 0.94], lift: 0.16 }),
      aerofoil(wing, m.shell, { side, span: [0.1, 0.98], chord: [0.01, 0.13], lift: 0.16 }),
      strip(side * 9.8, 2.6, side * 14, 7.2, 0.6, 2, m.lamp),
      gun(m, side * 7, 6.6, 1.2, 8, 0.6),
      pipe(
        [
          [side * 2.4, -4.4, 4.6],
          [side * 4.6, -5.6, 3.9],
          [side * 4.2, -9.4, 3.1],
          [side * 2, -11.4, 3],
        ],
        0.5,
        m.steel
      ),
      fin(
        m.accent,
        side,
        3,
        2.4,
        [
          [-7, 0],
          [-12.6, 4.4],
          [-15, 4.4],
          [-13, 0],
        ],
        0.85,
        0.5
      ),
    ])
  );
}

/** Scout: a dragonfly. One great lens, a jointed tail and four blade wings. */
export function buildScout() {
  const m = foundry('#a30d2c', '#ff2b45', '#ffd8d2');
  const front: Chord[] = [
    [1.2, 4.4, 1.6, 2, 0.8],
    [7, 6, 3, 1.8, 0.6],
    [11, 6.4, 5, 1.4, 0.3],
  ];
  const back: Chord[] = [
    [1.2, 0.2, -3, 1.6, 0.8],
    [6, -2.6, -6, 1.4, 0.6],
    [9.4, -6.6, -8.4, 1, 0.3],
  ];
  return launch(
    loft(
      [
        [0, -4, 1.6, 1.5, 1.4],
        [0, 1.4, 2, 2.3, 2.1],
        [0, 6.4, 2, 1.8, 1.7],
      ],
      m.shell
    ),
    // Jointed tail boom.
    [-5.2, -7.4, -9.4].map((y, i) =>
      loft(
        [
          [0, y - 1.1, 1.5, 0.9 - i * 0.14, 0.9],
          [0, y + 1.1, 1.5, 1.3 - i * 0.16, 1.2],
        ],
        i % 2 ? m.accent : m.steel
      )
    ),
    nozzle(m, 0, -12, 1.5, 0.95, 2.4),
    ellipsoid(0, 8.2, 2, 2.7, 2.7, 2.3, m.dark),
    ringZ(0, 8.4, 3.5, 1.9, 0.34, m.edge),
    ellipsoid(0, 8.4, 3.2, 1.6, 1.6, 1.4, m.lamp),
    ellipsoid(0, 8.7, 4.2, 0.6, 0.6, 0.5, m.hot),
    furnace(m, 0, 0.6, 3.6, 1.25, 1),
    twin((side) => [
      aerofoil(front, m.accent, { side }),
      aerofoil(back, m.accent, { side }),
      strip(side * 2, 4.4, side * 10.4, 6.2, 0.4, 2.7, m.lamp),
      strip(side * 2, -0.4, side * 8.6, -6, 0.4, 2.2, m.lamp),
      podY(side * 1.5, 11.4, 1.8, 0.3, 4, m.edge),
    ])
  );
}

/** Swarm: a loose ember held in two iron pincers. */
export function buildSwarm() {
  const m = foundry('#d99a08', '#ffc21a');
  return launch(
    ellipsoid(0, -0.6, 1.2, 3.5, 3.7, 2.8, m.coat),
    furnace(m, 0, -0.4, 3.3, 2.5, 2),
    nozzle(m, 0, -6.4, 1.2, 1.2, 2.8),
    twin((side) => [
      loft(
        [
          [side * 3, -4.6, 1.3, 1.5, 1],
          [side * 6.6, -2, 1.5, 1.9, 1.2],
          [side * 7, 3, 1.4, 1.5, 1],
          [side * 3.4, 7.6, 1.2, 0.2, 0.3],
        ],
        m.accent,
        { power: 3 }
      ),
      strip(side * 7.2, -1.6, side * 6.9, 3, 0.55, 2.75, m.dark),
      ellipsoid(side * 3.9, 6.9, 1.7, 0.5, 0.9, 0.5, m.hot),
    ])
  );
}

/** Swarmling: a splinter with a coal in its notch. */
export function buildSwarmling() {
  const m = foundry('#c8175d', '#ff4f8e', '#ffdfe9');
  return launch(
    twin((side) =>
      loft(
        [
          [side * 0.9, 5.2, 1, 0.2, 0.3],
          [side * 2.4, 1.6, 1.2, 1.5, 1],
          [side * 3.9, -2, 1.2, 1.4, 0.9],
          [side * 4.6, -5, 1, 0.2, 0.3],
        ],
        m.accent,
        { power: 3 }
      )
    ),
    ellipsoid(0, -0.6, 1.4, 1.9, 2.3, 1.7, m.dark),
    ellipsoid(0, -0.6, 2.4, 1.2, 1.5, 1, m.lamp),
    ellipsoid(0, -0.2, 3.1, 0.55, 0.7, 0.4, m.hot),
    ellipsoid(0, -3.6, 1, 0.7, 1.5, 0.7, m.lamp)
  );
}

/** Diver: a boring drill with a rocket behind it. Later frames pitch into the dive. */
export function buildDiver(frame: number) {
  const m = foundry('#a5168f', '#ff48d8', '#ffe2fb');
  const drill: Ring[] = [
    [0, 3.4, 2, 3.3, 3.1],
    [0, 8, 2, 2.2, 2.1],
    [0, 13.2, 2, 0.12, 0.12],
  ];
  const ship = new THREE.Group();
  ship.add(
    loft(
      [
        [0, -9, 2, 2.5, 2.3],
        [0, -3, 2.1, 3.3, 3],
        [0, 3.6, 2, 3.4, 3.2],
      ],
      m.accent,
      { power: 2.5 }
    ),
    loft(drill, m.steel, { power: 2 }),
    // The cutting thread winds from shoulder to tip.
    pipe(
      Array.from({ length: 30 }, (_, i) => {
        const u = i / 29;
        const r = 3.5 * (1 - u) ** 0.85 + 0.1;
        return [Math.cos(u * 17) * r, 3.6 + u * 9.2, 2 + Math.sin(u * 17) * r] as const;
      }),
      0.42,
      m.edge
    ),
    bandY(0, 3.4, 2, 3.4, 0.5, m.dark),
    bandY(0, 2.5, 2, 3.4, 0.26, m.lamp),
    furnace(m, 0, -2.6, 4.7, 1.8, 2),
    nozzle(m, 0, -12, 2, 2.3, 4.4),
    ...twin((side) => [
      fin(
        m.coat,
        side,
        2.4,
        1.6,
        [
          [1.6, 0],
          [-4, 7.6],
          [-9.4, 8.6],
          [-8, 0],
        ],
        1.32,
        0.6
      ),
      strip(side * 5.2, -2.6, side * 10, -7.2, 0.5, 3.8, m.lamp),
      banded(m, side * 4.1, -6, 1.6, 0.9, 7, 4),
    ])
  );
  ship.rotation.x = -frame * 0.35;
  return launch(ship);
}

/** Dodger: a bucket seat slung between two ducted fans. */
export function buildDodger() {
  const m = foundry('#0d7f83', '#23e0d2', '#e2fffb');
  return launch(
    loft(
      [
        [0, -7, 1.6, 0.9, 0.9],
        [0, -2, 2, 2.3, 1.9],
        [0, 3.6, 2, 2, 1.7],
        [0, 9.4, 1.5, 0.3, 0.4],
      ],
      m.accent
    ),
    cockpit(m, 2.2, 3.5, 1.15, 2.7, 1.1),
    box(0, -1.4, 1.4, 15, 1.5, 1.1, m.steel),
    nozzle(m, 0, -8.4, 1.6, 0.95, 2.4),
    twin((side) =>
      [
        ringZ(side * 8.8, -1, 1.7, 4.1, 0.9, m.accent),
        ringZ(side * 8.8, -1, 2.5, 4.1, 0.28, m.edge),
        cylZ(side * 8.8, -1, 0.7, 3.8, 0.3, m.dark),
        ringZ(side * 8.8, -1, 1.1, 2.9, 0.3, m.lamp),
        Array.from({ length: 5 }, (_, i) => {
          const a = (i / 5) * Math.PI * 2 + (side > 0 ? 0.2 : 0.5);
          const blade = box(side * 8.8 + Math.cos(a) * 1.9, -1 + Math.sin(a) * 1.9, 1.7, 3.4, 0.95, 0.2, m.steel);
          blade.rotation.set(0.3, 0, a);
          return blade;
        }),
        ellipsoid(side * 8.8, -1, 2.2, 1, 1, 0.8, m.accent),
        gun(m, side * 4, 3.4, 1.5, 6, 0.42),
        strip(side * 8.8, -4.6, side * 8.8, -7.6, 1.3, 1.6, m.accent),
      ].flat()
    )
  );
}

/** Lancer: a siege rail with a pilot strapped to its breech. Frames open the rails to charge. */
export function buildLancer(frame: number) {
  const m = foundry('#2f66c4', '#58b6ff', '#f2fbff');
  const gap = 1.25 + frame * 0.85;
  return launch(
    loft(
      [
        [0, -15, 1.6, 1.6, 1.5],
        [0, -9, 2, 3, 2.4],
        [0, -2, 2, 2.7, 2.2],
        [0, 3, 1.8, 1.7, 1.5],
      ],
      m.shell
    ),
    cockpit(m, -8.6, 4, 1.05, 2.7, 1),
    box(0, 9.4, 1.4, 0.85 + frame * 1.1, 15.6, 0.8, m.lamp),
    box(0, 9.4, 1.8, 0.4 + frame * 0.5, 15, 0.5, m.hot),
    nozzle(m, 0, -16, 1.6, 1.5, 3),
    twin((side) => [
      loft(
        [
          [side * (gap + 0.5), 0, 2, 1, 1.3],
          [side * (gap + 0.4), 9, 2, 0.85, 1.1],
          [side * gap, 17.6, 2, 0.3, 0.5],
        ],
        m.accent,
        { power: 4 }
      ),
      ...[3, 7, 11].map((y) => box(side * (gap + 0.9), y, 2, 1.9, 1, 3, m.steel)),
      ...[3, 7, 11].map((y) => box(side * (gap + 1.9), y, 2.3, 0.3, 1.3, 1.6, m.lamp)),
      fin(
        m.accent,
        side,
        2.6,
        1.8,
        [
          [-3.6, 0],
          [-10, 6],
          [-14.6, 6.6],
          [-12.6, 0],
        ],
        1.25,
        0.5
      ),
      banded(m, side * 3.6, -6, 2, 0.8, 8, 4),
    ])
  );
}

/** Splitter: two whole raiders clamped side by side, with the weld already glowing. */
export function buildSplitter() {
  const m = foundry('#d2560c', '#ff8a1c');
  const half: Ring[] = [
    [5.4, -8.6, 1.6, 1.8, 1.5],
    [6.6, -3, 2, 3.4, 2.5],
    [6.4, 3.4, 1.9, 3, 2.2],
    [4.4, 10, 1.5, 0.3, 0.5],
  ];
  return launch(
    pair(half, m.accent, { power: 2.6 }),
    pair(half, m.shell, { from: 0.64, to: 0.86, lift: 0.2, tuck: 0.8, steps: 10 }),
    box(0, -0.6, 1.8, 1, 11, 1, m.lamp),
    box(0, -0.6, 2.4, 0.4, 10, 0.4, m.hot),
    [-4.6, 3].map((y) => box(0, y, 2.6, 7, 1.7, 1.3, m.steel)),
    [-4.6, 3].map((y) => box(0, y, 3.4, 2, 2.2, 0.8, m.dark)),
    twin((side) => [
      furnace(m, side * 6.5, -1.6, 4, 2, 2),
      nozzle(m, side * 5.4, -9.8, 1.6, 1.4, 3),
      fin(
        m.coat,
        side,
        8.6,
        1.6,
        [
          [2, 0],
          [-3.4, 4.6],
          [-7, 4.6],
          [-5, 0],
        ],
        1.3,
        0.5
      ),
      gun(m, side * 9, 4.6, 1.5, 6, 0.5),
    ])
  );
}

/** Contact mine: two bolted halves, stubby horns and a fire showing through the joint. */
export function buildMine() {
  const m = foundry('#b8330f', '#ff4a12');
  const mine = new THREE.Group();
  mine.add(
    ellipsoid(0, 0, 0, 4.1, 4.1, 3.6, m.coat),
    ringZ(0, 0, 0.4, 4.1, 0.62, m.accent),
    cylZ(0, 0, 3.1, 2.3, 0.7, m.steel),
    cylZ(0, 0, 3.5, 1.7, 0.2, m.lamp),
    ellipsoid(0, 0, 3.6, 0.8, 0.8, 0.4, m.hot)
  );
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group();
    arm.add(
      podY(0, 4.9, 0.6, 0.85, 1.6, m.steel),
      podY(0, 5.8, 0.6, 0.5, 0.7, m.edge),
      box(0, 3, 2.6, 0.5, 1.3, 0.3, m.lamp)
    );
    arm.rotation.z = (i / 6) * Math.PI * 2;
    mine.add(arm);
  }
  return mine;
}
