import * as THREE from 'three';
import { MATERIALS, box, slab } from './kit';
import { engine, onSide, strip, SIDES } from './lightCraftParts';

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
