import * as THREE from 'three';
import { MATERIALS, PALETTE, box, slab } from './kit';
import { canopy, engine, onSide, strip, vents, SIDES } from './lightCraftParts';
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
  return ship;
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
