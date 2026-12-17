import type * as THREE from 'three';
import type { ShipHullId } from '../../../src/config/shipHulls';
import { undercarriage } from '../../../src/config/undercarriage';
import { box, MATERIALS, slab, mirrored } from './kit';
import { strip, SIDES, vents } from './lightCraftParts';

// The same folded shoulders and running lights appear in the banking,
// hangar, rear and side renders. Do not extend the combat footprint.
export function equip(ship: THREE.Group, id: ShipHullId) {
  const fit = undercarriage[id];
  const colour = (rgb: number) => '#' + rgb.toString(16).padStart(6, '0');
  const fairing = MATERIALS.armour(colour(fit.shell)),
    trim = MATERIALS.armour(colour(fit.trim)),
    steel = MATERIALS.titanium(),
    black = MATERIALS.recess(),
    edge = MATERIALS.edge();
  const lamp = MATERIALS.glow(colour(fit.trim), 1.9);
  const width = fit.mass * 1.3 + 2.7;
  ship.add(
    slab(
      mirrored([
        [0, 13],
        [width, 4],
        [width, -10],
        [2, -15],
      ]),
      1.4,
      0.32,
      steel,
      -1.7
    )
  );
  for (const side of SIDES) {
    const x = side * width;
    ship.add(
      slab(
        [
          [x * 0.65, 8],
          [x * 1.23, 3],
          [x * 1.4, -9],
          [x * 0.65, -13],
        ],
        1.65,
        0.23,
        fairing,
        -1.12
      ),
      box(x * 1.27, -4, -0.17, 0.54, 9, 0.56, black),
      box(x * 1.34, -5, -0.17, 0.34, 4.6, 0.24, lamp),
      strip(x * 0.95, -4.8, x * 0.95, -11.8, 1.08, 4.12, steel, 0.48),
      strip(x * 0.95, -5, x * 0.95, -7.8, 0.4, 4.39, lamp),
      vents(x * 0.95, -10, 4.4, 1.04, 2.4, 4, black),
      strip(x * 0.7, 6.6, x * 0.96, 3, 0.44, 4.42, trim),
      box(x * 0.98, -13, 3.98, 1.53, 0.39, 0.35, edge)
    );
    for (const y of [-8, 5]) {
      ship.add(box(x * 0.94, y, -1.46, 1.46, 4.1, 0.77, black), box(x * 0.94, y, -1.87, 1.13, 3.7, 0.28, trim));
    }
  }
  return ship;
}
