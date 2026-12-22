import { equip } from './landingKit';
import * as THREE from 'three';
import { MATERIALS, box, slab, podY, mirrored } from './kit';
import { canopy, engine, onSide, strip, vents, SIDES, type Pt, type Side } from './lightCraftParts';
import { bandY } from './bossKit';
import { fairing } from './airframe';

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
