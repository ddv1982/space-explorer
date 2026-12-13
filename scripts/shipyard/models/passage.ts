import * as THREE from 'three';
import { buildPlayerShip } from './playerShip';
import { MATERIALS, box, ellipsoid, podY, slab } from './kit';
import { ringZ } from './bossKit';

// Film-scale views use the same hull as the combat sprites. Tilt nose away from the pilot.
function interceptor(bank: number) {
  const ship = buildPlayerShip();
  const chrome = MATERIALS.edge(),
    steel = MATERIALS.titanium(),
    glow = MATERIALS.glow('#6eefff');
  for (const side of [-1, 1]) {
    for (const [radius, depth, material] of [
      [2.08, -18, steel],
      [1.75, -18.54, chrome],
      [1.54, -18.9, steel],
      [1.24, -19.2, glow],
    ] as const) {
      ship.add(podY(side * 3.2, depth, 1.5, radius, 0.65, material));
    }
    const fin = slab(
      [
        [0, 1],
        [0, -8],
        [4, -10],
        [3, -5],
      ],
      0.28,
      0.09,
      chrome
    );
    fin.position.set(6 * side, -6, 3);
    fin.rotation.y = -side * 1.25;
    ship.add(fin);
  }
  ship.rotation.set(-1.11, bank * 0.38, 0, 'XYZ');
  return ship;
}

/** A ray with folded, luminous fins and a trailing row of photophores. */
function ray() {
  const group = new THREE.Group(),
    pearl = MATERIALS.armour('#527bc0'),
    lit = MATERIALS.glow('#41daca', 1.8);
  group.add(ellipsoid(0, 0, 0, 4, 8, 2, pearl));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const u = i / 16;
      const x = side * (2 + u * 15);
      const y = 2.3 - 7 * u * u;
      const bone = ellipsoid(x, y, Math.sin(u * 6) * 1.3, 1, 6.6 - 5 * u, 0.85, pearl);
      bone.rotation.z = 0.47 * side;
      group.add(
        bone,
        ellipsoid(x - side * 1.86 * (1 - u), y + 5.4 - 4 * u, Math.sin(u * 6) * 1.3 + 0.67, 0.36, 0.63, 0.36, lit)
      );
    }
    for (let i = 0; i < 25; i++) {
      group.add(
        ellipsoid(
          side * (1.7 + 0.05 * i + 0.6 * Math.sin(i * 0.22)),
          -5 - i * 0.36,
          1,
          0.25,
          0.32,
          0.2,
          i % 4 ? pearl : lit
        )
      );
    }
  }
  return group;
}

function harbour() {
  const ring = new THREE.Group(),
    silver = MATERIALS.edge(),
    navy = MATERIALS.armour('#36527a'),
    steel = MATERIALS.titanium(),
    light = MATERIALS.glow('#4bceff');
  for (const r of [9.5, 10, 12, 12.6]) ring.add(ringZ(0, 0, 0, r, 0.28, steel));
  for (let i = 0; i < 36; i++) {
    const block = new THREE.Group();
    block.rotation.z = (i * Math.PI) / 18;
    block.add(
      box(0, 11, 0, 1.78, 2.1, 1.4, navy),
      box(0.14, 11, 1, 1.22, 1.7, 0.78, silver),
      box(0, 9.7, 0.56, 1.44, 0.15, 0.4, light),
      box(-0.45, 11.3, 1.4, 0.15, 1, 0.08, steel)
    );
    if (i % 3 === 0) block.add(box(0, 12.6, 0.9, 0.42, 2.3, 0.65, steel), box(0, 13.7, 0.9, 0.28, 0.36, 0.7, light));
    if (i % 9 === 0) block.add(box(0, 10.8, 1.4, 3.8, 3.8, 1, navy), box(0, 10.8, 2.1, 2.7, 0.4, 0.2, light));
    ring.add(block);
  }
  return ring;
}
export function buildPassage(i: number) {
  return i < 3 ? interceptor(i - 1) : i === 3 ? ray() : harbour();
}
