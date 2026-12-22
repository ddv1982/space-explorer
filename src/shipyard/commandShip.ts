import * as THREE from 'three';
import { MATERIALS, box, slab, podY } from './kit';
import { canopy, engine, onSide, strip, vents, SIDES } from './lightCraftParts';

// A forked destroyer, a carrier with two flight decks, and a broad plated dreadnought.
export function commandShip(frame: number) {
  const hull = new THREE.Group(),
    armour = MATERIALS.armour(['#a0442a', '#293c88', '#713460'][frame]);
  const trim = MATERIALS.titanium(),
    dark = MATERIALS.recess(),
    light = MATERIALS.glow(['#ff8745', '#86deff', '#ff67aa'][frame]);
  const tip = [22, 14, 9][frame];
  hull.add(
    slab(
      [
        [-10, -19],
        [-13, 3],
        [-5, tip],
        [5, tip],
        [13, 3],
        [10, -19],
      ],
      4,
      0.6,
      trim
    ),
    box(0, -2, 5, 11, 30, 4, armour),
    canopy(0, 0, 7, 5, 7, 2, '#ffa352')
  );
  for (const sign of SIDES) {
    const x = (n: number) => sign * n;
    hull.add(
      slab(
        onSide(
          [
            [6, tip - 4],
            [22, frame === 2 ? 18 : 7],
            [40, frame === 0 ? -8 : 10],
            [39, -12],
            [24, -18],
            [6, -10],
          ],
          sign
        ),
        3,
        0.6,
        armour
      ),
      box(x(24), 0, 3.8, 14, frame === 2 ? 26 : 34, 3, trim),
      box(x(24), 1, 5.6, 10, 26, 1, dark),
      strip(x(18), -13, x(18), 12, 1, 6, light),
      engine(x(22), -20, 1, 3, dark, '#ff5533', '#ffffff'),
      engine(x(7), -21, 2, 2, dark, '#ff5533', '#ffffff')
    );
    for (let i = 0; i < 4; i++)
      hull.add(box(x(24), 10 - i * 6, 7, 8, frame === 1 ? 1 : 4, 1.8, i === 0 ? light : armour));
    if (frame === 0) hull.add(podY(x(26), 13, 4, 2, 19, trim));
    if (frame === 2) hull.add(podY(x(36), 4, 3, 4, 24, trim), vents(x(36), 4, 7, 5, 13, 6, dark));
    hull.add(vents(x(11), -6, 5, 4, 14, 7, dark), strip(x(4), 4, x(4), 13, 1.4, 8, light));
  }
  const root = new THREE.Group();
  hull.rotation.z = Math.PI;
  root.add(hull);
  return root;
}
