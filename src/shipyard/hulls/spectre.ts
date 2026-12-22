import * as THREE from 'three';
import { craftMaterials, facet } from '../craft';
import { box, mirrored } from '../kit';
import { onSide, strip } from '../lightCraftParts';

/** Phase runner. A flying wing folded from dark facets, with no body, no fins and nothing round. */
export function buildSpectre() {
  const m = craftMaterials({
    shell: '#8b7cc0',
    coat: '#3b3270',
    accent: '#9a4cf5',
    glow: '#b468ff',
    hot: '#f6e8ff',
    glass: '#c07aff',
    wear: 0.12,
    metalness: 0.35,
    calm: 1,
  });
  const ship = new THREE.Group();
  ship.add(
    // The whole ship is one sawtooth sheet.
    facet(
      mirrored([
        [0, 17],
        [4.4, 9.2],
        [17, -8.4],
        [14.8, -12.2],
        [10.4, -8],
        [7.4, -14.4],
        [4, -11],
        [2.4, -14.6],
        [0, -12],
      ]),
      0,
      1.5,
      0.07,
      m.coat
    ),
    facet(
      mirrored([
        [0, 13.6],
        [2.4, 8.4],
        [4.2, -2],
        [2.6, -10.4],
        [0, -8.4],
      ]),
      1.8,
      1.9,
      0.42,
      m.shell
    ),
    // Prism canopy.
    facet(
      mirrored([
        [0, 10],
        [1.5, 6.2],
        [1.2, 0.6],
        [0, -0.8],
      ]),
      3.2,
      1.2,
      0.5,
      m.glass
    ),
    strip(0, -3.4, 0, -8.2, 0.34, 3.9, m.lamp)
  );
  for (const side of [1, -1] as const) {
    const x = (n: number) => side * n;
    const plate = (z: number, height: number, inset: number, material: THREE.Material, ...points: [number, number][]) =>
      facet(onSide(points, side), z, height, inset, material);
    ship.add(
      plate(1.4, 0.9, 0.14, m.shell, [2.4, 9.4], [4.2, 7], [9.8, -1.2], [8, -4.4], [4.8, -1.4]),
      plate(1.3, 0.8, 0.16, m.shell, [10.4, -1.8], [16, -8.6], [14.6, -10.8], [10.6, -7]),
      plate(1.3, 0.7, 0.16, m.accent, [8.6, -5], [9.8, -7.4], [7.4, -12.8], [5.4, -9.6]),
      plate(1.3, 0.9, 0.2, m.shell, [4.8, -2.4], [7.6, -4.8], [5, -9.4], [3.6, -10]),
      // Edges burn where the cloak is stitched to the hull.
      strip(x(1.2), 14.4, x(4.5), 8.5, 0.46, 1.5, m.lamp),
      strip(x(4.9), 7.9, x(16.2), -7.9, 0.46, 1.5, m.lamp),
      strip(x(14.4), -11.4, x(10.6), -7.8, 0.22, 1.45, m.dim),
      strip(x(5.4), 2.4, x(9), -2.8, 0.2, 2.42, m.dim),
      // Slit exhausts: wide, flat and hard to see from the ground.
      box(x(4.9), -11.7, 1.4, 4, 2.4, 1.5, m.dark),
      box(x(4.9), -13, 1.5, 3.2, 0.8, 0.8, m.lamp),
      box(x(4.9), -13.2, 1.7, 1.9, 0.7, 0.7, m.hot)
    );
    // Phase emitters set flush in the wing.
    for (const [px, py] of [
      [7.1, 0.2],
      [12.4, -6],
    ] as const)
      ship.add(
        plate(2, 0.5, 0.3, m.dark, [px, py + 1.3], [px + 1.2, py], [px, py - 1.3], [px - 1.2, py]),
        plate(2.4, 0.4, 0.3, m.lamp, [px, py + 0.7], [px + 0.6, py], [px, py - 0.7], [px - 0.6, py])
      );
  }
  return ship;
}
