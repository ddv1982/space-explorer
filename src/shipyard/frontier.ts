import * as THREE from 'three';
import { MATERIALS, box, podY, slab } from './kit';
import { cylZ, ringZ } from './bossKit';

// Non-interactive models seen below the flight plane, rendered with the fleet's materials.
export function buildFrontier(variant: number) {
  const root = new THREE.Group();
  const metal = MATERIALS.titanium(),
    shell = MATERIALS.ceramic(),
    black = MATERIALS.recess();
  const stripe = MATERIALS.armour('#d97836'),
    lamp = MATERIALS.glow('#ffb95a'),
    port = MATERIALS.glow('#69e3ff');
  if (variant === 0) {
    // Open construction slip. Each rib carries a pair of articulated repair arms.
    for (const side of [-1, 1]) {
      const x = side * 20;
      root.add(box(x, 0, 0, 5, 80, 5, metal), box(x, 0, 3, 1, 77, 1, black));
      for (let j = 0; j < 7; j++) {
        const y = -35 + j * 11.5;
        root.add(
          box(x, y, 3, 7, 9, 2, j % 3 === 0 ? stripe : shell),
          box(x, y, 5, 3, 7, 2, metal),
          box(x - side * 5, y, 6, 9, 2, 3, black),
          box(x - side * 9, y, 8, 2, 2, 6, shell),
          box(x - side * 10, y, 11, 2, 1, 1, port)
        );
        const brace = box(x + side * 4, y, -2, 1, 14, 1, metal);
        brace.rotation.z = side * (j % 2 ? -0.58 : 0.58);
        root.add(brace);
        if (j % 2 === 0) root.add(box(0, y, -4, 40, 2, 2, metal), box(x, y, 6, 1, 5, 1, lamp));
      }
    }
    root.rotation.set(0.59, 0.44, -0.92);
  } else if (variant === 1) {
    // A fractured carrier. Expose the keel and separate the stern from the bow.
    for (const stern of [false, true]) {
      const hull = new THREE.Group(),
        sign = stern ? -1 : 1;
      hull.add(
        slab(
          [
            [-12, 0],
            [-13, sign * 19],
            [-6, sign * 34],
            [5, sign * 37],
            [12, sign * 22],
            [11, 0],
            [4, sign * 4],
            [-3, sign * 2],
          ],
          5,
          0.45,
          black
        )
      );
      for (let i = -3; i <= 3; i++) {
        const length = 32 - Math.abs(i) * 4;
        hull.add(box(i * 3.1, sign * length * 0.4, 2, 1, length + 6, 3, metal));
        if ((i === 1 || i === -2) && stern) continue;
        for (let j = 0; j < 3; j++) {
          const tile = length / 3;
          hull.add(
            box(
              i * 3.1,
              sign * (tile * (j + 0.5) + 3),
              5,
              2.85,
              tile - 0.55,
              4 - Math.abs(i) * 0.67,
              j === 1 && i === 2 ? stripe : i % 2 ? metal : shell
            )
          );
        }
      }
      for (const side of [-1, 1]) {
        hull.add(
          podY(side * 12, sign * 12, 2, 3, 24, metal),
          podY(side * 12, sign * 14, 2, 3.2, 9, shell),
          box(side * 9, sign * 9, 6, 1, 6, 0.5, lamp)
        );
        if (stern) hull.add(podY(side * 6, -24, 0, 4, 19, black));
      }
      hull.position.set(stern ? -5 : 2, sign * 6, 0);
      hull.rotation.z = stern ? -0.23 : 0.14;
      root.add(hull);
    }
    root.rotation.set(0.43, -0.36, 1.02);
  } else {
    // Refinery with nested rotating habitats, tank farms and cooling fins.
    root.add(cylZ(0, 0, 0, 9, 36, metal), cylZ(0, 0, 18, 8, 3, shell), ringZ(0, 0, 20, 5, 0.9, port));
    for (let i = 0; i < 16; i++) {
      const section = new THREE.Group();
      section.rotation.z = (i * Math.PI) / 8;
      section.add(
        box(24, 0, 0, 22, 1.5, 2, metal),
        box(30, 0, 1, 8, 10, 5, i % 4 ? metal : shell),
        box(30, 0, 4, 5, 8, 1, black),
        box(33, 0, 4, 1, 6, 1, lamp)
      );
      if (i % 2 === 0) section.add(box(13, 0, 3, 10, 3, 6, metal), podY(20, 0, 6, 3.5, 7, shell));
      if (i % 4 === 0) for (let f = 0; f < 3; f++) section.add(box(38 + f * 3, 0, 0, 1.5, 14, 5, metal));
      root.add(section);
    }
    for (const z of [-3, 2]) root.add(ringZ(0, 0, z, 28, 2, metal), ringZ(0, 0, z, 34, 0.9, stripe));
    root.rotation.set(0.73, -0.14, -0.16);
  }
  return root;
}
