import { equip } from './landingKit';
import * as THREE from 'three';
import { MATERIALS, PALETTE, box, slab, podY, mirrored } from './kit';
import { canopy, engine, onSide, strip, vents, SIDES, type Pt, type Side } from './lightCraftParts';
import { bandY } from './bossKit';
import { fairing } from './airframe';

/** Survey interceptor. A pearl lifting body between two independent drive nacelles. */
export function buildPlayerShip(): THREE.Group {
  const ship = new THREE.Group();
  const pearl = MATERIALS.ceramic(),
    navy = MATERIALS.armour('#123254'),
    amber = MATERIALS.armour('#ec6411');
  const dark = MATERIALS.recess(),
    steel = MATERIALS.titanium(),
    edge = MATERIALS.edge(),
    cyan = MATERIALS.glow('#11c1ff');
  for (const side of SIDES) {
    const wing = new THREE.Group();
    const x = (value: number) => value * side;
    wing.add(
      slab(
        onSide(
          [
            [1, 10],
            [5, 7],
            [15.4, -5.7],
            [15.8, -13.8],
            [12.5, -11],
            [4, -9],
            [1, -13],
          ],
          side
        ),
        1,
        0.28,
        navy
      )
    );
    wing.add(
      slab(
        onSide(
          [
            [4, 7.5],
            [14.7, -6],
            [14.6, -10.9],
            [8.8, -6.8],
            [4, -6],
          ],
          side
        ),
        0.66,
        0.19,
        pearl,
        1.25
      )
    );
    wing.add(
      slab(
        onSide(
          [
            [8, 2.1],
            [12, -3],
            [11.3, -8.6],
            [8.5, -6.8],
          ],
          side
        ),
        0.24,
        0.08,
        amber,
        2.15
      )
    );
    wing.add(strip(x(7.5), 2.6, x(12.8), -4.1, 0.4, 2.53, edge));
    wing.add(strip(x(9.4), -0.8, x(9.1), -6.3, 0.48, 2.5, navy));
    wing.add(strip(x(12), -7, x(14.5), -9, 0.5, 2.2, navy));
    wing.add(strip(x(14.8), -5.8, x(15.15), -11.4, 0.7, 1.8, cyan));
    wing.add(
      slab(
        onSide(
          [
            [8, -7.3],
            [11.3, -10.4],
            [9.1, -13.9],
            [6.8, -12],
          ],
          side
        ),
        1,
        0.22,
        steel,
        0.45
      )
    );
    // Separate trailing flaps and exposed hinges are visible in the rear-view close-up.
    for (let i = 0; i < 3; i++) {
      const u = 9.4 + i * 2.15,
        v = -9.2 - i * 0.95;
      wing.add(
        box(x(u), v, 0.3, 1.88, 3.8, 1.15, steel),
        box(x(u), v, 1, 1.5, 3.1, 0.38, i === 1 ? amber : pearl),
        box(x(u), v - 1.92, 0.28, 1.48, 0.5, 0.5, dark),
        box(x(u), v - 2.2, 0.3, 0.85, 0.1, 0.18, cyan)
      );
    }
    wing.rotation.y = side * 0.13;
    ship.add(wing);
    const nacelle = fairing(
      [
        [10, 0.2, 1.2, 0.1],
        [4, 1.6, 1.5, 1.35],
        [-6, 2.4, 1.8, 1.65],
        [-14, 1.7, 1.6, 1.2],
        [-16, 1.3, 1.5, 0.4],
      ],
      navy
    );
    nacelle.position.x = x(5.3);
    ship.add(nacelle);
    ship.add(strip(x(5.3), 5, x(5.3), -10, 0.58, 3.52, cyan));
    ship.add(box(x(5.3), -10, 3.5, 3.1, 5, 0.5, dark));
    ship.add(vents(x(5.3), -10, 3.9, 2.8, 4, 5, steel));
    ship.add(
      slab(
        onSide(
          [
            [6.1, -2],
            [7.4, -4.6],
            [7.5, -16.2],
            [6, -13],
          ],
          side
        ),
        1,
        0.18,
        pearl,
        3.25
      )
    );
    ship.add(strip(x(6.8), -9, x(6.8), -12.5, 1.2, 4.52, amber));
    for (let j = 0; j < 4; j++) ship.add(bandY(x(3.2), -15 - j * 0.76, 1.5, 1.83, 0.15, j === 1 ? cyan : edge));
    ship.add(box(x(5.8), -12.5, 2.4, 0.74, 6, 1.6, steel), box(x(5.8), -15.56, 2.4, 0.44, 0.2, 0.77, cyan));
    ship.add(engine(x(3.2), -18, 1.5, 1.65, steel, PALETTE.playerAccent, '#ebffff', 6));
  }
  ship.add(
    fairing(
      [
        [19.8, 0.16, 0, 0.3],
        [12, 2.2, 1.2, 1.5],
        [4, 4.5, 2, 2.5],
        [-4, 4, 2, 2.6],
        [-14, 2.8, 1.8, 1.7],
        [-17, 0.18, 1.6, 0.3],
      ],
      pearl
    )
  );
  ship.add(
    fairing(
      [
        [16.3, 0.06, 2.4, 0.05],
        [8, 2.2, 3.4, 1.6],
        [0, 2.7, 4.1, 1.6],
        [-9, 0.1, 4, 0.1],
      ],
      navy
    )
  );
  ship.add(canopy(0, 5.1, 5, 1.92, 4.9, 1.32, '#0086c4'));
  ship.add(strip(0, 15, 0, 11.3, 0.57, 3.5, amber));
  ship.add(strip(0, -1.7, 0, -12.5, 0.58, 5.45, cyan));
  for (const side of SIDES) ship.add(strip(side * 2.7, -5, side * 1.35, -11.6, 0.62, 4.39, amber));
  return equip(ship, 'vanguard');
}

// A small, shared overlay sheet. Each fitting has port, neutral and starboard poses.
export function buildFitting(frame: number) {
  const group = new THREE.Group();
  const style = Math.floor(frame / 3);
  const ceramic = MATERIALS.ceramic(),
    metal = MATERIALS.titanium(),
    edge = MATERIALS.edge();
  const colour = ['#15deff', '#ff9e38', '#bd79ff'][style];
  const lamp = MATERIALS.glow(colour),
    paint = MATERIALS.armour(['#1368a7', '#b65416', '#512182'][style]);
  for (const side of SIDES) {
    const x = (v: number) => v * side;
    if (style === 0) {
      group.add(
        slab(
          onSide(
            [
              [8, 6],
              [12, 0],
              [16, -16],
              [11, -10],
              [8, -6],
            ],
            side
          ),
          0.7,
          0.16,
          ceramic,
          2.4
        )
      );
      group.add(strip(x(9), 3, x(14), -12, 0.95, 3.38, paint), strip(x(11), -1, x(15), -14, 0.46, 3.54, lamp));
      group.add(engine(x(9), -12, 2, 1.3, metal, colour, '#ebffff', 4));
    } else if (style === 1) {
      group.add(
        slab(
          onSide(
            [
              [6, 7],
              [12, 6],
              [16, 1],
              [16, -11],
              [13, -14],
              [6, -8],
            ],
            side
          ),
          1.6,
          0.25,
          metal,
          2
        )
      );
      group.add(box(x(10), -2, 4, 6, 12, 0.8, paint), box(x(10), 0.3, 4.55, 5, 6, 0.42, ceramic));
      for (let j = 0; j < 3; j++) group.add(box(x(10), -4 - j, 4.6, 4, 0.45, 0.4, j === 0 ? lamp : edge));
      group.add(strip(x(14), 1, x(14), -10, 1, 4, edge));
    } else {
      group.add(
        slab(
          onSide(
            [
              [5, 9],
              [9, 4],
              [12, -9],
              [10, -15],
              [6, -6],
            ],
            side
          ),
          0.65,
          0.18,
          paint,
          3
        )
      );
      group.add(strip(x(7), 6, x(11), -9, 0.72, 4, lamp), strip(x(8), 2, x(14), -6, 0.5, 4, edge));
      group.add(strip(x(14), -5, x(15), -12, 0.7, 3.2, lamp));
    }
  }
  group.rotation.y = ((frame % 3) - 1) * 0.49;
  return group;
}

/** Author plates in starboard coordinates and reflect them across the keel. */
function sidePanel(side: Side) {
  return (material: THREE.Material, z: number, depth: number, ...outline: Pt[]) =>
    slab(onSide(outline, side), depth, Math.min(0.23, depth * 0.28), material, z);
}

/** Kestrel-R. The survey arrays ride ahead of the lifting surfaces, clear of the drive wash. */
export function buildKestrelShip(): THREE.Group {
  const ship = new THREE.Group();
  const pearl = MATERIALS.ceramic(),
    teal = MATERIALS.armour('#08625e'),
    gold = MATERIALS.armour('#f5a324'),
    dark = MATERIALS.recess(),
    steel = MATERIALS.titanium(),
    edge = MATERIALS.edge(),
    mint = MATERIALS.glow('#16efb0');

  for (const side of SIDES) {
    const wing = new THREE.Group();
    const x = (n: number) => side * n;
    const plate = sidePanel(side);
    // Cranked leading edge and a swept gold flash over the pearl wing skin.
    wing.add(
      plate(teal, 0, 0.92, [2, 0], [7, 1], [15.4, 10.5], [14.5, 0.6], [11.7, -6.8], [5.3, -13.1], [2, -10]),
      plate(pearl, 1, 0.55, [4.1, -0.5], [7.5, 0.4], [14, 7.9], [12.5, 0.2], [9.4, -4.7], [5, -8.6]),
      plate(gold, 1.7, 0.26, [7.6, 0.3], [10.4, 3.3], [9.5, -4], [7.4, -5.9]),
      strip(x(6.6), 0.7, x(13.9), 8.7, 0.43, 1.98, edge),
      strip(x(8.7), -2, x(12.9), 2.6, 0.4, 2.1, teal),
      strip(x(5.3), -6, x(7.7), -3.1, 0.44, 1.89, steel)
    );
    // Tapered wingtip sensor housings, with a bright outer aperture.
    const array = fairing(
      [
        [12.4, 0.09, 0.65, 0.1],
        [6, 1, 1.1, 1],
        [1.2, 0.81, 1.2, 0.7],
        [-0.7, 0.18, 0.7, 0.2],
      ],
      teal
    );
    array.position.x = x(14.55);
    wing.add(
      array,
      strip(x(14.6), 8.9, x(14.6), 2.1, 0.64, 2.08, mint),
      box(x(14.55), 1.6, 1.74, 1.42, 0.84, 0.42, gold)
    );
    // Each elevon pivots on its own exposed titanium hinge.
    for (let i = 0; i < 3; i++) {
      const flap = new THREE.Group();
      flap.add(
        box(0, 0, 0, 1.7, 3.5, 0.75, steel),
        box(0, -0.23, 0.48, 1.42, 2.6, 0.33, i === 1 ? teal : pearl),
        box(0, 1.3, 0.46, 1.24, 0.44, 0.48, dark),
        box(0, -1.69, 0.34, 1.04, 0.24, 0.27, mint)
      );
      flap.position.set(x(7.3 + i * 1.93), -10.55 + i * 2, 1.08);
      flap.rotation.set(-0.2, 0, -side * 0.19);
      wing.add(flap);
    }
    wing.rotation.y = side * 0.14;
    ship.add(wing);
    ship.add(
      plate(teal, 0.53, 0.63, [1, 14.4], [7.1, 9.3], [6.5, 7.3], [1.6, 10.4]),
      strip(x(2.1), 12.8, x(6.3), 9.2, 0.56, 1.4, gold)
    );
    const pod = fairing(
      [
        [7, 0.12, 1.1, 0.15],
        [1, 1.24, 1.35, 1.24],
        [-8, 2, 1.6, 1.62],
        [-14.5, 1.48, 1.5, 1.12],
        [-16, 0.9, 1.4, 0.5],
      ],
      teal
    );
    pod.position.x = x(4);
    ship.add(
      pod,
      strip(x(4), 3.7, x(4), -7.5, 0.52, 3.15, mint),
      plate(pearl, 2.24, 0.62, [5, -2], [6.7, -6.5], [6, -15.4], [4.9, -12]),
      strip(x(5.88), -8.5, x(5.7), -11.8, 0.83, 3.09, gold),
      box(x(3.83), -10.2, 3.13, 2.47, 5, 0.42, dark),
      vents(x(3.83), -10.2, 3.49, 2.08, 4.2, 5, steel),
      engine(x(3.05), -18, 1.4, 1.53, steel, '#16efb0', '#eafff8', 6)
    );
    for (let j = 0; j < 4; j++) ship.add(bandY(x(3.05), -14.4 - j * 0.77, 1.4, 1.65, 0.15, j === 2 ? mint : edge));
  }
  ship.add(
    fairing(
      [
        [20.6, 0.08, 0.2, 0.1],
        [13, 1.7, 1, 1.4],
        [4, 3.65, 1.8, 2.4],
        [-5, 3.24, 1.9, 2.35],
        [-13, 2.4, 1.7, 1.55],
        [-17, 0.12, 1.4, 0.15],
      ],
      pearl
    ),
    fairing(
      [
        [17, 0.05, 1.8, 0.05],
        [8, 1.83, 3, 1.53],
        [0, 2.3, 3.7, 1.42],
        [-12, 0.14, 3, 0.1],
      ],
      teal
    ),
    canopy(0, 6.1, 4.5, 1.69, 5.08, 1.32, '#00bca3'),
    strip(0, 15.9, 0, 12.1, 0.53, 3.43, gold),
    strip(0, -1.2, 0, -10.7, 0.53, 4.94, mint)
  );
  for (const side of SIDES) ship.add(strip(side * 2.08, -4.6, side * 0.86, -11.2, 0.49, 4.04, gold));
  return equip(ship, 'kestrel');
}

/** Bastion Mk II. Two long armoured booms straddle a recessed bridge and a deep central radiator. */
export function buildBastionShip(): THREE.Group {
  const ship = new THREE.Group();
  const steel = MATERIALS.titanium(),
    cobalt = MATERIALS.armour('#163f80'),
    ceramic = MATERIALS.ceramic(),
    amber = MATERIALS.armour('#ff801b'),
    dark = MATERIALS.recess(),
    glow = MATERIALS.glow('#ff7918'),
    cyan = MATERIALS.glow('#34caff');

  for (const side of SIDES) {
    const x = (n: number) => n * side;
    const plate = sidePanel(side);
    // Load-bearing yoke and three separate overlapping sponson guards.
    ship.add(
      plate(steel, 0, 1.65, [2, 6.8], [10, 8.5], [15.6, 3], [15.6, -7.2], [10, -13.7], [3, -14.5]),
      plate(cobalt, 1.85, 1.14, [10, 9], [12.7, 8], [15.6, 3.3], [15.6, -2], [10, -5]),
      plate(amber, 3.19, 0.47, [11.1, 6.9], [12.8, 6.1], [15.2, 2.4], [15.2, 0.7], [11.1, 3.6]),
      plate(ceramic, 2, 0.84, [11, -4.9], [15.6, -2.8], [15.6, -6.9], [11, -10.8]),
      plate(cobalt, 1.85, 0.8, [11, -11.4], [14.7, -8.5], [13.2, -13.6], [10.4, -15.7]),
      strip(x(13.4), -5.3, x(13.4), -7.5, 0.76, 3.15, cobalt),
      strip(x(15.1), 1.1, x(15.1), -2.2, 0.57, 3.26, glow)
    );
    const boom = fairing(
      [
        [16.3, 0.91, 1.6, 0.81],
        [12.8, 2.1, 2, 1.76],
        [6, 2.85, 2.1, 2.31],
        [-5, 3, 2.2, 2.27],
        [-13.5, 2.05, 2, 1.51],
        [-16.1, 1.4, 1.7, 0.7],
      ],
      cobalt
    );
    boom.position.x = x(8.95);
    ship.add(
      boom,
      podY(x(8.95), 16.7, 2, 0.88, 4.85, steel),
      podY(x(8.95), 18.3, 2, 1.04, 0.55, glow),
      podY(x(8.95), 14.7, 2, 1.21, 1.1, amber),
      plate(
        ceramic,
        3.33,
        1.18,
        [7.45, 12.6],
        [10.3, 12.6],
        [11.4, 8.9],
        [11.4, 3.4],
        [8.95, 1.2],
        [6.65, 3.4],
        [6.65, 9.3]
      ),
      plate(amber, 4.76, 0.27, [7.9, 12.6], [9.85, 12.6], [9.85, 6.1], [8.95, 5], [7.9, 6.1]),
      strip(x(7.14), 4.8, x(8.98), 3.15, 0.54, 4.91, cobalt),
      strip(x(8.98), 3.15, x(10.9), 4.8, 0.54, 4.91, cobalt),
      plate(steel, 4.1, 0.62, [6.68, 2.2], [8.95, 0.1], [11.45, 2.2], [11.45, -7], [6.68, -7]),
      box(x(9), -3.62, 4.88, 3.56, 6.47, 0.48, dark),
      vents(x(9), -3.62, 5.22, 3.07, 5.67, 6, steel),
      strip(x(11.25), 0.8, x(11.25), -6.1, 0.51, 5, glow),
      plate(ceramic, 3.3, 0.98, [6.9, -7.7], [11, -7.7], [10.5, -13.1], [9, -15], [7.65, -13.1]),
      box(x(8.95), -9.3, 4.63, 3.73, 1.34, 0.26, amber),
      box(x(8.95), -12.5, 4.59, 1.4, 1.66, 0.28, cobalt),
      engine(x(5.2), -17.35, 1.68, 2.13, steel, '#ff7d21', '#fff4d6', 7.4)
    );
    for (let j = 0; j < 4; j++) ship.add(bandY(x(5.2), -13.3 - j * 0.93, 1.68, 2.26, 0.2, j === 2 ? glow : steel));
    ship.add(box(x(5.15), -4.1, 3.03, 1.45, 14.5, 0.95, dark), strip(x(5.15), 1.4, x(5.15), -9.8, 0.57, 3.64, glow));
  }
  ship.add(
    fairing(
      [
        [16, 1.36, 0.7, 0.6],
        [12, 3.45, 1.72, 2.15],
        [4, 5.32, 2.2, 2.86],
        [-6, 5.12, 2.3, 2.82],
        [-12.6, 3.7, 2, 1.6],
        [-15, 1.35, 1.6, 0.45],
      ],
      ceramic
    ),
    fairing(
      [
        [14.7, 0.61, 2, 0.45],
        [8.4, 3.1, 3.9, 1.52],
        [2, 4, 4.3, 1.52],
        [-5.7, 2.95, 4, 1.65],
        [-10, 1.42, 3.8, 0.5],
      ],
      cobalt
    ),
    canopy(0, 5.2, 5.65, 2.62, 4, 1.51, '#149bc9'),
    strip(0, 13.8, 0, 10.1, 1.32, 4.87, amber),
    slab(
      mirrored([
        [0, -2.6],
        [3.1, -1.4],
        [3.8, -8.3],
        [2.25, -12.1],
      ]),
      0.72,
      0.19,
      steel,
      4.82
    ),
    box(0, -7.08, 5.65, 4.47, 6.37, 0.38, dark),
    vents(0, -7.08, 5.99, 3.9, 5.88, 5, steel),
    strip(0, -4.8, 0, -9.6, 0.58, 6.25, cyan)
  );
  for (const side of SIDES) ship.add(strip(side * 3, -3, side * 2.86, -8.6, 0.55, 5.89, amber));
  return equip(ship, 'bastion');
}
